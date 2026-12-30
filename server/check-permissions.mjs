import "dotenv/config"
import process from "node:process"
import mongoose from "mongoose"
import { checkPermissions, runtimePermissions } from "./permissions.js"

for (const [collection, actions] of runtimePermissions) console.log(collection, actions.join(", "))
try {
  await mongoose.connect(process.env.MONGO_URI, {
    autoCreate: false, autoIndex: false, tls: true, serverSelectionTimeoutMS: 10000,
    ...(process.env.MONGO_DB ? { dbName: process.env.MONGO_DB } : {}),
  })
  const db = mongoose.connection.db
  if (db.databaseName === "test") console.warn("Using the test database. Confirm the intended database before deployment.")
  if (!await checkPermissions(db)) throw new Error()
  console.log("Database role matches the runtime policy.")
} catch {
  console.error("Could not verify least-privilege access. Review the database settings and assigned role.")
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
