import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import { readFileSync } from "node:fs"
import { createApp } from "./app.js"
import { productionSettings } from "./security.js"
import { hasRuntimePermissions, runtimePermissions } from "./permissions.js"
import Review from "./models/Review.js"

const origin = "https://portal.example.org"
const env = {
  NODE_ENV: "production", FRONTEND_ORIGINS: origin, TRUSTED_PROXY_CIDRS: "127.0.0.1/32",
  MONGO_URI: "mongodb+srv://db.example.org", MONGO_DB: "jansevak", FIREBASE_CHECK_REVOKED: "true",
}
async function serve(t, overrides = {}) {
  const app = createApp("uploads", productionSettings({ ...env, ...overrides }))
  const server = app.listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => server.close())
  return (path, headers = {}, options = {}) => fetch("http://127.0.0.1:" + server.address().port + path, {
    ...options, headers: { "X-Forwarded-Proto": "https", ...headers },
  })
}

test("production rejects non-TLS data services, unsafe proxy and debug settings", () => {
  for (const invalid of [
    { NODE_ENV: "prod" }, { LOCAL_API: "1" }, { DEBUG: "*" }, { NODE_OPTIONS: "--inspect" },
    { FIREBASE_AUTH_EMULATOR_HOST: "localhost" }, { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
    { MONGO_DB: "admin" }, { MONGO_DB: "" }, { FIREBASE_CHECK_REVOKED: "false" },
    { MONGO_URI: "mongodb://insecure" }, { MONGO_URI: env.MONGO_URI + "/?tls=false" },
    { REDIS_URL: "redis://example.org" }, { FRONTEND_ORIGINS: "*" },
    { FRONTEND_ORIGINS: "http://example.org" }, { TRUSTED_PROXY_CIDRS: "0.0.0.0/0" },
  ]) assert.throws(() => productionSettings({ ...env, ...invalid }), /production security/)
  assert.throws(() => productionSettings(env, ["--inspect-brk=9229"]), /production security/)
  assert.equal(productionSettings(env).production, true)
})

test("only the designated Render web service trusts one TLS proxy by default", async t => {
  const render = { RENDER: "true", RENDER_SERVICE_TYPE: "web",
    RENDER_EXTERNAL_HOSTNAME: "jansevak-2.onrender.com", TRUSTED_PROXY_CIDRS: "" }
  const app = createApp("uploads", productionSettings({ ...env, ...render }))
  assert.equal(app.get("trust proxy"), 1)
  const request = await serve(t, render)
  assert.equal((await request("/", { Origin: origin })).status, 200)
  assert.equal((await request("/", { "X-Forwarded-Proto": "http" })).status, 403)
  for (const override of [{ RENDER: "" }, { RENDER_SERVICE_TYPE: "pserv" },
    { RENDER_EXTERNAL_HOSTNAME: "other.onrender.com" }, { TRUSTED_PROXY_CIDRS: "192.0.2.1" }]) {
    const other = await serve(t, { ...render, ...override })
    assert.equal((await other("/")).status, 403)
  }
})

test("TLS enforcement ignores forwarded headers outside the proxy list", async t => {
  const direct = await serve(t, { TRUSTED_PROXY_CIDRS: "" })
  assert.equal((await direct("/")).status, 403)
  const request = await serve(t)
  assert.equal((await request("/", { "X-Forwarded-Proto": "http" })).status, 403)
  const response = await request("/", { Origin: origin })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("access-control-allow-origin"), origin)
  assert.equal(response.headers.get("x-powered-by"), null)
  assert.equal(response.headers.get("x-content-type-options"), "nosniff")
  assert.equal(response.headers.get("x-frame-options"), "DENY")
  assert.match(response.headers.get("strict-transport-security"), /31536000/)
  assert.match(response.headers.get("content-security-policy"), /default-src 'none'/)
  assert.equal((await request("/api/admin/issues", { Origin: origin })).status, 401)
  for (const foreign of [origin + ".invalid", "null", "http://localhost:5180"]) {
    const denied = await request("/api/admin/session", { Origin: foreign })
    assert.equal(denied.status, 403)
    assert.equal(denied.headers.get("access-control-allow-origin"), null)
  }
  const preflight = await request("/api/admin/google", { Origin: origin, "Access-Control-Request-Method": "POST" }, { method: "OPTIONS" })
  assert.equal(preflight.status, 204)
  assert.match(preflight.headers.get("access-control-allow-headers"), /X-Super-Admin/i)
})

test("malformed input, internal failures and missing paths never echo sensitive data", async t => {
  const request = await serve(t)
  const marker = "internal-only-canary"
  t.mock.method(Review, "aggregate", async () => { throw new Error(marker) })
  const post = body => request("/api/admin/login", { "Content-Type": "application/json" }, { method: "POST", body })
  for (const [res, status] of [
    [await post("{" + marker), 400], [await post(marker.repeat(3000)), 413],
    [await request("/api/reviews"), 503], [await request("/" + marker), 404],
    [await request("/api/issues/%ZZ/status", {}, { method: "PATCH" }), 400],
  ]) {
    assert.equal(res.status, status)
    assert.match(res.headers.get("cache-control"), /no-store/)
    assert.doesNotMatch(await res.text(), /internal-only-canary|SyntaxError|node_modules|stack|MongoServerError/)
  }
})

test("database privileges must match the specific database, collection and action", () => {
  const roles = [...runtimePermissions].map(([collection, actions]) => ({ resource: { db: "portal", collection }, actions }))
  assert.ok(hasRuntimePermissions("portal", roles))
  assert.equal(hasRuntimePermissions("other", roles), false)
  assert.equal(hasRuntimePermissions("portal", roles.slice(1)), false)
  for (const resource of [{ db: "portal", collection: "" }, { cluster: true }, { db: "portal", collection: "admins" }]) {
    assert.equal(hasRuntimePermissions("portal", [...roles, { resource, actions: ["remove"] }]), false)
  }
})

test("frontend deployment policy blocks framing and limits geolocation to this site", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"))
  const entries = Object.fromEntries(config.headers[0].headers.map(({ key, value }) => [key, value]))
  assert.equal(config.outputDirectory, "dist")
  assert.match(entries["Content-Security-Policy"], /frame-ancestors 'none'/)
  assert.match(entries["Content-Security-Policy"], /upgrade-insecure-requests/)
  assert.doesNotMatch(entries["Content-Security-Policy"], /unsafe-eval/)
  assert.match(entries["Permissions-Policy"], /geolocation=\(self\)/)
})
