import { Secret, TOTP } from "otpauth"
import { createInterface } from "node:readline/promises"
import process from "node:process"

if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("Use a private interactive terminal.")
const terminal = createInterface({ input: process.stdin, output: process.stdout, historySize: 0 })
try {
  const username = (await terminal.question("Existing Super Admin ID: ")).trim()
  if (!username) throw new Error("An ID is required.")
  const secret = new Secret({ size: 20 })
  console.log("Private setup key for your authenticator. Select time-based, SHA1, 6 digits, 30 seconds.")
  console.log(secret.base32)
  const code = (await terminal.question("Current code from the authenticator: ")).trim()
  if (new TOTP({ secret }).validate({ token: code, window: 0 }) !== 0) throw new Error("Setup not confirmed.")
  console.log("Store this JSON privately as SUPER_ADMIN_TOTP_KEYS on the API server. Merge with existing entries.")
  console.log(JSON.stringify({ [username]: secret.base32 }))
  console.log("Clear this terminal and wait for the next code before signing in.")
} finally {
  terminal.close()
}
