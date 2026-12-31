import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

// Only the reviewed Firebase Web SDK key may be published. This is its SHA-256 fingerprint.
const firebaseWeb = "293636ca25d61363fff35d43280a5bd3cfae6cd2b1f46e4e77e19747328d3822"
const rules = [
  ["authenticator setup data", /otpauth:\/\/(?:totp|hotp)\/[^\s"'\x60]*[?&]secret=[A-Z2-7]{8,}|^\s*SUPER_ADMIN_TOTP_KEYS[ \t]*=[ \t]*[^\s#]/im],
  ["private key", /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/],
  ["service account", /"type"\s*:\s*"service_account"/],
  ["URL with credentials", /\b[a-z][\w+.-]*:\/\/[^\s/"'@]*:[^\s/"'@]+@/i],
  ["cloud or repository credential", /\b(?:A(?:KI|SI)A[A-Z0-9]{16}|gh[pousr]_[\w-]{30,}|github_pat_[\w-]{30,}|npm_[\w-]{30,}|GOCSPX-[\w-]{20,}|ya29\.[\w-]{24,}|xox[baprs]-[\w-]{10,}|[rs]k_(?:live|test)_[\w-]{16,}|sk-[\w-]{24,}|jsv_[a-f0-9]{64})/],
  ["signed token", /\beyJ[\w-]{12,}\.[\w-]{12,}\.[\w-]{12,}/],
  ["embedded authorization", /\b(?:Bearer|Basic)\s+[A-Za-z0-9+/._=-]{16,}/i],
  ["credential assignment", /(?<![\w/-])(?!(?:INVALID|MISSING)_)(?:[\w]+_)?(?:password|passwd|api_?key|private_?key|access_?key|client_?secret|secret|access_?token|auth_?token|refresh_?token|token|_authToken)["']?\s*[:=]\s*["'\x60](?!(?:current|new)-password["'])[^"'\x60\r\n]{8,}["'\x60]/i],
  ["environment credential", /^\s*(?:export\s+)?(?:\w+_)?(?:PASSWORD|TOKEN|SECRET|API_KEY|PRIVATE_KEY|MONGO_URI|REDIS_URL)[ \t]*=[ \t]*[^\s#$"']+/m],
]
const privatePath = /(^|\/)(?:\.env(?:\..+)?|\.npmrc|\.netrc|\.secrets\/.*|id_(?:rsa|ed25519)|.*\.(?:pem|key|p12|pfx|jks)|(?:credentials.*|application_default_credentials|.*(?:service[-_]?account|firebase-adminsdk).*)\.json)$/i

export function inspect(file, contents) {
  const alerts = []
  if (privatePath.test(file) && !/(^|\/)\.env\.example$/.test(file)) alerts.push("private file")
  if (/^(?:public|dist)\//.test(file) && /(?:^|\/)(?:server|uploads|\.git)\/|\.map$|\.env\.example$/i.test(file)) {
    alerts.push("non-public build artifact")
  }
  const sanitized = contents.replace(/AIza[\w-]{35}/g, key => {
    if (createHash("sha256").update(key).digest("hex") !== firebaseWeb) alerts.push("unreviewed Google API key")
    return ""
  })
  for (const [name, pattern] of rules) if (pattern.test(sanitized)) alerts.push(name)
  return alerts
}

function* walk(dir, build) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name).replaceAll("\\", "/")
    if (!build && (["node_modules", ".git", "dist", ".vercel", "server/node_modules", "server/uploads", "uploads"].includes(path)
        || /^(?:server\/)?\.env(?:\..+)?$/.test(path) && path !== ".env.example" && path !== "server/.env.example")) continue
    if (entry.isSymbolicLink()) throw new Error("Unexpected symbolic link in " + dir)
    if (entry.isDirectory()) yield* walk(path, build)
    else if (entry.isFile()) yield path
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const build = process.argv.includes("--dist")
  const tracked = process.argv.includes("--tracked")
  const files = tracked
    ? execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean)
    : walk(build ? "dist" : ".", build)
  let count = 0
  for (const file of files) {
    count++
    for (const reason of inspect(file, readFileSync(file, "utf8"))) {
      console.error(file + " - " + reason + " (value withheld)")
      process.exitCode = 1
    }
  }
  console.log("Scanned " + count + " files for credentials.")
}
