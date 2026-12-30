import { TOTP } from "otpauth"
import process from "node:process"

// Only trusted operators provision seeds. No web enrollment or password-only fallback.
export function verifyCode(username, code, now = Date.now()) {
  if (typeof code !== "string" || !/^[0-9]{6}$/.test(code)) return null
  let keys
  try { keys = JSON.parse(process.env.SUPER_ADMIN_TOTP_KEYS || "{}") } catch { return null }
  if (!keys || typeof keys !== "object" || Array.isArray(keys) || !Object.hasOwn(keys, username)) return null
  const seed = keys[username]
  if (typeof seed !== "string" || !/^[A-Z2-7]{32}$/.test(seed)) return null
  const otp = new TOTP({ secret: seed, period: 30, digits: 6, algorithm: "SHA1" })
  if (otp.validate({ token: code, timestamp: now, window: 0 }) !== 0) return null
  return Math.floor(now / 30000)
}
