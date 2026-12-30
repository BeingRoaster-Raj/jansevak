import mongoose from "mongoose"
import { createHash } from "node:crypto"

// MongoDB shares attempt windows and logout markers across API replicas.
// TTL is for cleanup. Attempt windows and max session age are checked separately.
export const AuthState = mongoose.model("AuthState", new mongoose.Schema({
  _id: String, count: Number, expires: { type: Date, expires: 0 },
}))

const key = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex")
const windowMs = 15 * 60000
export const maxAge = 12 * 3600

export async function reserveAttempt(scope, identity, limit, now = Date.now(), duration = windowMs) {
  const _id = key(scope, identity)
  const expires = new Date(now + duration)
  // Upsert conflicts on an existing active window are expected. Only the
  // conditional increment below can reserve one of its remaining attempts.
  try {
    await AuthState.updateOne({ _id, expires: { $lte: new Date(now) } },
      { $set: { expires, count: 1 } }, { upsert: true })
    return true
  } catch (error) {
    if (error.code !== 11000) throw error
  }
  const result = await AuthState.updateOne({ _id, expires: { $gt: new Date(now) }, count: { $lt: limit } },
    { $inc: { count: 1 } })
  return result.matchedCount === 1
}

export async function limitUnlock(req, res, next) {
  if (await reserveAttempt("unlock", req.userId, 5)) return next()
  res.set("Retry-After", "900").status(429).json({ message: "Too many attempts. Try again in 15 minutes." })
}

export function accountBudget(scope, limit) {
  return async (req, res, next) => {
    if (await reserveAttempt(scope, req.userId, limit)) return next()
    res.set("Retry-After", "900").status(429).json({ message: "Too many requests. Try again in 15 minutes." })
  }
}

// Reserve a short-lived marker after validation. No raw report content is stored.
export async function reserveReport(req) {
  const { title, location, description, category = "Other" } = req.body
  const values = [title, location, description, category].map(text => text.trim().replace(/\s+/gu, " ").toLowerCase())
  return reserveAttempt("report-repeat", [req.userId, ...values], 1, Date.now(), 60000)
}

export function sessionKey(uid, time) {
  return key("logout", uid, time)
}

export async function endSession(req, res) {
  await AuthState.updateOne({ _id: req.sessionKey },
    { $set: { expires: new Date(Date.now() + maxAge * 1000) } }, { upsert: true })
  res.sendStatus(204)
}
