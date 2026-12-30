import GoogleAdmin, { gmailAddress } from "./models/GoogleAdmin.js"
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import { promisify } from "node:util"
import Admin from "./models/Admin.js"
import { initializeApp } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"

const firebase = initializeApp({ projectId: "jansevak-b2254" })
const derive = promisify(scrypt)
const digest = value => createHash("sha256").update(value).digest("hex")

export async function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const key = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
  return salt + ":" + key.toString("hex")
}

export async function authenticate(username, password, uid) {
  const account = await Admin.findOne({ username, role: "superadmin" }).select("+password +passwordHash")
  const candidate = await hashPassword(password, account?.passwordHash?.split(":")[0])
  const valid = account?.passwordHash
    ? timingSafeEqual(Buffer.from(digest(candidate)), Buffer.from(digest(account.passwordHash)))
    : account?.password === password
  if (account?.role !== "superadmin" || !valid) return null
  const token = "jsv_" + randomBytes(32).toString("hex")
  account.passwordHash = candidate
  account.password = undefined
  account.tokenHash = digest(uid + ":" + token)
  account.expires = new Date(Date.now() + 8 * 3600000)
  await account.save()
  return { token, ...profile(account) }
}

export function profile(account) {
  return { userId: String(account._id), username: account.username, role: account.role }
}

export async function requireAccount(req, res, next) {
  const token = req.get("Authorization")?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return res.status(401).json({ message: "Please sign in again." })

  let claims
  try {
    claims = await getAuth(firebase).verifyIdToken(token)
  } catch {
    return res.status(401).json({ message: "Please sign in again." })
  }
  req.userId = claims.uid
  if (claims.email_verified === true && claims.firebase?.sign_in_provider === "google.com") {
    const email = gmailAddress(claims.email)
    if (email && await GoogleAdmin.exists({ _id: email })) {
      req.admin = { _id: claims.uid, username: email, role: "admin" }
    }
  }
  next()
}

export async function requireSuperAdmin(req, res, next) {
  const token = req.get("X-Super-Admin")
  if (token && /^jsv_[a-f0-9]{64}$/.test(token)) {
    req.tokenHash = digest(req.userId + ":" + token)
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
