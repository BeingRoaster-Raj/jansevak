import { createInterface } from "node:readline/promises"
import { Writable } from "node:stream"
import { existsSync } from "node:fs"
import mongoose from "mongoose"
import dotenv from "dotenv"
import { hashPassword } from "./auth.js"
import Admin from "./models/Admin.js"

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  throw new Error("Run this command in a private interactive terminal.")
}
dotenv.config({ path: existsSync(".env") ? ".env" : "../../server/.env", quiet: true })
const terminal = createInterface({
  input: process.stdin,
  output: new Writable({ write(chunk, encoding, done) { done() } }),
  terminal: true,
  historySize: 0,
})
terminal.on("SIGINT", () => process.exit(2))
async function prompt(message) {
  process.stdout.write(message)
  const input = await terminal.question("")
  console.log()
  return input
}

async function reset() {
  console.log("JanSevak | Super admin password reset. Input is hidden. Ctrl+C cancels.")
  const username = (await prompt("Existing super admin username: ")).trim()
  if (!username || username.length > 128 || username.includes("\u0000")) throw new Error()
  if (!process.env.MONGO_DB) throw new Error()
  const target = { username, role: "superadmin" }
  console.log("Matching entries will change the password and revoke the current admin session.")
  let password
  while (true) {
    password = await prompt("New password (at least 12 characters): ")
    if (password.trim().length < 12 || password.length > 1024 || password.includes("\u0000")) {
      console.log("Use 12 to 1024 characters without null bytes.")
      continue
    }
    if (password === await prompt("Confirm new password: ")) break
    console.log("Passwords did not match. Please try again.")
  }
  const passwordHash = await hashPassword(password)
  await mongoose.connect(process.env.MONGO_URI, {
    ...(process.env.MONGO_DB ? { dbName: process.env.MONGO_DB } : {}),
    tls: true,
    autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 10000,
  })
  const result = await Admin.collection.updateOne(target, {
    $set: { passwordHash },
    $unset: { password: 1, tokenHash: 1, expires: 1 },
  }, { upsert: false, writeConcern: { w: "majority" } })
  if (result.modifiedCount !== 1) throw new Error()
  console.log("Password updated. Use Admin login in JanSevak.")
}

try {
  await reset()
} catch {
  console.error("Could not confirm the reset. Check your connection and account configuration.")
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
  terminal.close()
}
