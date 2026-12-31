import "dotenv/config"
import process from "node:process"
import { configureCache } from "./cache.js"
import { createApp } from "./app.js"
import { productionSettings } from "./security.js"
import { legacyCount, readyKeys } from "./readiness.js"
import { checkPermissions } from "./permissions.js"
import mongoose from "mongoose"
import { randomUUID } from "node:crypto"
import { getAuth } from "firebase-admin/auth"

let stage = "production settings"
try {
  const settings = productionSettings(process.env, process.execArgv)
  stage = "authenticator configuration"
  if (settings.production && !readyKeys(process.env.SUPER_ADMIN_TOTP_KEYS)) throw new Error()
  if (settings.production) {
    stage = "Firebase account lookup"
    // Verify revocation lookup permissions without reading a resident's profile.
    try {
      await getAuth().getUser(randomUUID())
    } catch (error) {
      if (error.code !== "auth/user-not-found") throw error
    }
  }
  stage = "API configuration"
  const app = createApp("uploads", settings)
  mongoose.set("debug", false)
  mongoose.set("maxTimeMS", 5000)
  stage = "MongoDB connection"
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 12000, waitQueueTimeoutMS: 5000, maxPoolSize: 20,
    autoCreate: false, autoIndex: false,
    ...(settings.production ? { tls: true } : {}),
    ...(process.env.MONGO_DB ? { dbName: process.env.MONGO_DB } : {}),
  })
  stage = "MongoDB runtime permissions"
  if (settings.production && !await checkPermissions(mongoose.connection.db)) {
    throw new Error()
  }
  stage = "admin credential readiness"
  if (settings.production && await legacyCount(mongoose.connection.db)) throw new Error()
  stage = "API listener"
  configureCache(app, process.env.REDIS_URL, process.env.REDIS_PREFIX)
  const port = Number(process.env.PORT || 5000)
  const listener = app.listen(port, settings.production ? "0.0.0.0" : "127.0.0.1", error => {
    if (error) {
      console.error("API listener unavailable.")
      process.exit(1)
    }
    console.info("JanSevak API ready.")
  })
  listener.requestTimeout = 60000
  listener.headersTimeout = 15000
} catch {
  console.error("API startup blocked at " + stage + ".")
  process.exit(1)
}
