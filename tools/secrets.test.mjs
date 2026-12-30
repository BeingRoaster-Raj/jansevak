import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { inspect } from "./check-secrets.mjs"
import { clientEndpoint } from "./client-config.mjs"

test("preview metadata is ignored without allowing unrelated frontend settings", () => {
  const env = {
    VITE_VERCEL_ENV: "preview",
    VITE_VERCEL_URL: "preview.example.org",
    VITE_VERCEL_GIT_COMMIT_REF: "security-hardening",
  }
  assert.equal(clientEndpoint(env, true), clientEndpoint({}, true))
  assert.equal(clientEndpoint({ ...env, VITE_API_ENDPOINT: "/api" }, true), "/api")
  assert.throws(() => clientEndpoint({ ...env, VITE_PRIVATE_KEY: "fixture" }, true))
})

test("only reviewed public Firebase configuration passes", () => {
  assert.deepEqual(inspect("src/Firebase.js", readFileSync("src/Firebase.js", "utf8")), [])
  assert.ok(inspect("dist/app.js", "AIza" + "a".repeat(35)).length)
})

test("frontend settings are limited to a public URL, with no credentials in errors", () => {
  assert.equal(clientEndpoint({ VITE_API_ENDPOINT: "http://localhost:5182/api/" }), "http://localhost:5182/api")
  assert.throws(() => clientEndpoint({ VITE_API_ENDPOINT: "http://localhost:5182/api" }, true))
  assert.equal(clientEndpoint({ VITE_API_ENDPOINT: "/api" }, true), "/api")
  const secret = "dummy" + "credential"
  for (const env of [
    { VITE_PRIVATE_KEY: secret },
    { VITE_API_ENDPOINT: "https://user:" + secret + "@example.org/api" },
    { VITE_API_ENDPOINT: "https://example.org/api?" + secret },
    { VITE_API_ENDPOINT: "http://example.org/api" },
    { VITE_API_ENDPOINT: secret },
  ]) {
    assert.throws(() => clientEndpoint(env), error => !error.message.includes(secret))
  }
})

test("source and compiled credentials are detected with redacted diagnostics", () => {
  const secret = "test" + "credential".repeat(2)
  for (const sample of [
    "mongodb+srv://user:" + secret + "@example.invalid/db",
    "rediss://:" + secret + "@example.invalid",
    "-----BEGIN " + "PRIVATE KEY-----",
    "ghp_" + "a".repeat(36),
    "jsv_" + "b".repeat(64),
    JSON.stringify({ client_secret: secret }),
    "const pass" + "word = " + JSON.stringify(secret),
    "VITE_API_KEY=" + secret,
    "Authorization: Bearer " + secret,
  ]) {
    for (const file of ["src/test.js", "dist/assets/test.js"]) {
      const alerts = inspect(file, sample)
      assert.ok(alerts.length)
      assert.ok(!alerts.join().includes(secret))
    }
  }
  for (const file of ["dist/.env", "dist/a.map", "public/key.pem", "server/.env", "dist/server/index.js"]) {
    assert.ok(inspect(file, "").length)
  }
})

test("distinguishes an SDK template from a provisioned authenticator", () => {
  const url = "otpauth:" + "//totp/account?issuer=example&secret="
  assert.deepEqual(inspect("dist/client.js", url + "$" + "{key}"), [])
  assert.ok(inspect("dist/client.js", url + "A".repeat(32)).includes("authenticator setup data"))
  assert.ok(inspect("test.txt", "SUPER_ADMIN_" + "TOTP_KEYS={}").includes("authenticator setup data"))
})
