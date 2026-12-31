import "dotenv/config"
import process from "node:process"
import { configureCache } from "./cache.js"
import { createApp } from "./app.js"
import { productionSettings } from "./security.js"
import { legacyCount, readyKeys } from "./readiness.js"
import { checkPermissions } from "./permissions.js"
import mongoose from "mongoose"

try {
  const settings = productionSettings(process.env, process.execArgv)
  if (settings.production && !readyKeys(process.env.SUPER_ADMIN_TOTP_KEYS)) throw new Error()
  const app = createApp("uploads", settings)
  mongoose.set("debug", false)
  mongoose.set("maxTimeMS", 5000)
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 12000, waitQueueTimeoutMS: 5000, maxPoolSize: 20,
    autoCreate: false, autoIndex: false,
    ...(settings.production ? { tls: true } : {}),
    ...(process.env.MONGO_DB ? { dbName: process.env.MONGO_DB } : {}),
  })
  if (settings.production && !await checkPermissions(mongoose.connection.db)) {
    throw new Error()
  }
  if (settings.production && await legacyCount(mongoose.connection.db)) throw new Error()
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
  console.error("API startup blocked. Check production settings, database connectivity and runtime permissions.")
  process.exit(1)
}
