import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { createServer } from "vite"

const envFile = ["server/.env", "../server/.env"].find(path => existsSync(path))
if (!envFile && !process.env.MONGO_URI) throw new Error("Set MONGO_URI in server/.env")
const api = spawn(process.execPath, [
  ...(envFile ? ["--env-file=../" + envFile] : []), "server.js",
], {
  cwd: "server", stdio: "inherit",
  env: { ...process.env, PORT: "5182", LOCAL_API: "1" },
})
process.on("exit", () => api.kill())
api.on("exit", code => process.exit(code || 1))
process.env.VITE_API_ENDPOINT = "http://127.0.0.1:5182/api"
const vite = await createServer({ server: { host: "localhost", port: 5180 } })
await vite.listen()
vite.printUrls()
