import "dotenv/config"
import mongoose from "mongoose"
import process from "node:process"
import { collections, legacyCount } from "./readiness.js"

try {
  if (!process.env.MONGO_DB || !process.env.MONGO_URI) throw new Error()
  await mongoose.connect(process.env.MONGO_URI, {
    dbName: process.env.MONGO_DB, tls: true, autoCreate: false, autoIndex: false,
    serverSelectionTimeoutMS: 10000,
  })
  if (process.argv.includes("--create-indexes")) {
    for (const model of collections) await model.createIndexes()
    console.log("Declared indexes created. No existing indexes were dropped.")
  }
  const count = await legacyCount(mongoose.connection.db)
  console.log("Admin records requiring a credential reset:", count)
  if (count) process.exitCode = 1
} catch {
  console.error("Database preparation failed. Verify the database, operator permissions and required indexes.")
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
