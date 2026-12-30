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
  const target = { username: "BeingRoaster09", role: "superadmin" }
  console.log("JanSevak | Reset password for " + target.username)
  console.log("Input is hidden. Press Enter after each password. Ctrl+C cancels.")
  console.log("Matching entries will change the password and revoke the current admin session.")
  let password
  while (true) {
    password = await prompt("New password (at least 12 characters): ")
    if (password.trim().length < 12) {
      console.log("Please use at least 12 characters.")
      continue
    }
    if (password === await prompt("Confirm new password: ")) break
    console.log("Passwords did not match. Please try again.")
  }
  const passwordHash = await hashPassword(password)
  await mongoose.connect(process.env.MONGO_URI, {
    autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 10000,
  })
  const result = await Admin.updateOne(target, {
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
