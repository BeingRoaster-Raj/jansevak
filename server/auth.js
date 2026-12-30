import { verifyCode } from "./otp.js"
import { AuthState, sessionKey, maxAge } from "./authState.js"
import GoogleAdmin, { gmailAddress } from "./models/GoogleAdmin.js"
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import { promisify } from "node:util"
import Admin from "./models/Admin.js"
import { initializeApp } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"
import process from "node:process"
import { Buffer } from "node:buffer"

const firebase = initializeApp({ projectId: "jansevak-b2254" })
const providers = new Set(["google.com", "facebook.com", "password"])
const checkRevoked = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS) || process.env.FIREBASE_CHECK_REVOKED === "true"
const derive = promisify(scrypt)
const digest = value => createHash("sha256").update(value).digest("hex")

export async function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const key = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
  return salt + ":" + key.toString("hex")
}

export async function authenticate(username, password, binding, code) {
  const account = await Admin.findOne({ username, role: "superadmin" }).select("+passwordHash")
  const candidate = await hashPassword(password, account?.passwordHash?.split(":")[0])
  const valid = account?.passwordHash
    ? timingSafeEqual(Buffer.from(digest(candidate)), Buffer.from(digest(account.passwordHash)))
    : false
  if (account?.role !== "superadmin" || !valid) return null
  const step = verifyCode(username, code)
  if (step === null) return null
  const expires = new Date(Date.now() + 15 * 60000)
  const token = "jsv_" + randomBytes(32).toString("hex")
  // A concurrent reset or demotion must win over an in-flight login.
  const saved = await Admin.updateOne(
    {
      _id: account._id, username, role: "superadmin", passwordHash: account.passwordHash,
      // Consume the time step and replace the previous session atomically.
      $or: [{ lastOtpStep: { $exists: false } }, { lastOtpStep: { $lt: step } }],
    },
    {
      $set: {
        tokenHash: digest(binding + ":" + token),
        expires, lastOtpStep: step,
      },
    },
    { runValidators: true },
  )
  if (saved.matchedCount !== 1) return null
  return { token, expires, ...profile(account) }
}

export function profile(account) {
  return { userId: String(account._id), username: account.username, role: account.role }
}

export async function requireAccount(req, res, next) {
  const token = req.get("Authorization")?.match(/^Bearer ([^\s,]+)$/i)?.[1]
  if (!token) return res.status(401).json({ message: "Please sign in again." })

  let claims
  try {
    claims = await getAuth(firebase).verifyIdToken(token, checkRevoked)
  } catch {
    return res.status(401).json({ message: "Please sign in again." })
  }
  if (typeof claims?.uid !== "string" || !claims.uid.trim() ||
      claims.firebase?.tenant || !providers.has(claims.firebase?.sign_in_provider)) {
    return res.status(401).json({ message: "A supported sign-in is required." })
  }
  const age = Math.floor(Date.now() / 1000) - claims.auth_time
  if (!Number.isSafeInteger(claims.auth_time) || age < -60 || age >= maxAge) {
    return res.status(401).json({ message: "Please sign in again." })
  }
  req.sessionKey = sessionKey(claims.uid, claims.auth_time)
  if (await AuthState.exists({ _id: req.sessionKey })) {
    return res.status(401).json({ message: "Please sign in again." })
  }
  req.userId = claims.uid
  req.admin = null
  if (claims.email_verified === true && claims.firebase?.sign_in_provider === "google.com") {
    const email = gmailAddress(claims.email)
    const grant = email && await GoogleAdmin.findById(email).select("createdAt")
    if (grant) {
      req.admin = { _id: claims.uid, username: email, role: "admin" }
      req.adminBinding = JSON.stringify(["totp-v1", claims.uid, email, grant.createdAt, claims.auth_time])
    }
  }
  next()
}

export async function requireSuperAdmin(req, res, next) {
  const token = req.get("X-Super-Admin")
  if (req.admin && req.adminBinding && token && /^jsv_[a-f0-9]{64}$/.test(token)) {
    req.tokenHash = digest(req.adminBinding + ":" + token)
    const owner = await Admin.exists({
      role: "superadmin", tokenHash: req.tokenHash, expires: { $gt: new Date() },
    })
    if (owner) return next()
  }
  res.status(403).json({ message: "Sign in again to unlock Super Admin." })
}

export const requireAdmin = [requireAccount, (req, res, next) => {
  if (!req.admin) return res.status(403).json({ message: "Admin access required." })
  next()
}]
