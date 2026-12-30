import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import { randomUUID } from "node:crypto"
import process from "node:process"
import { Secret, TOTP } from "otpauth"
import { getAuth } from "firebase-admin/auth"
import { createApp } from "./app.js"
import { authenticate, hashPassword } from "./auth.js"
import { AuthState, maxAge } from "./authState.js"
import { verifyCode } from "./otp.js"
import Admin from "./models/Admin.js"
import GoogleAdmin from "./models/GoogleAdmin.js"
import { allowAttempt, clearAttempts, authNotice, recoveryNotice } from "../src/loginAttempts.js"

function authenticator(t) {
  const otp = new TOTP({ secret: new Secret({ size: 20 }) })
  const prior = process.env.SUPER_ADMIN_TOTP_KEYS
  process.env.SUPER_ADMIN_TOTP_KEYS = JSON.stringify({ fixture: otp.secret.base32 })
  t.after(() => {
    if (prior === undefined) delete process.env.SUPER_ADMIN_TOTP_KEYS
    else process.env.SUPER_ADMIN_TOTP_KEYS = prior
  })
  return otp
}

test("only the current 30-second code works and missing configuration fails closed", t => {
  const otp = authenticator(t)
  const timestamp = 1800000000000
  const code = otp.generate({ timestamp })
  assert.equal(verifyCode("fixture", code, timestamp + 29999), timestamp / 30000)
  for (const time of [timestamp - 1, timestamp + 30000]) {
    if (otp.generate({ timestamp: time }) !== code) assert.equal(verifyCode("fixture", code, time), null)
  }
  for (const value of [undefined, 123456, "12345", "abcdef", "1234567"]) {
    assert.equal(verifyCode("fixture", value, timestamp), null)
  }
  assert.equal(verifyCode("other", code, timestamp), null)
  process.env.SUPER_ADMIN_TOTP_KEYS = "invalid"
  assert.equal(verifyCode("fixture", code, timestamp), null)
})

test("only one simultaneous unlock can consume the same code and an old code cannot reopen a session", async t => {
  const otp = authenticator(t)
  const now = 1800000001000
  t.mock.method(Date, "now", () => now)
  const password = randomUUID()
  const account = { _id: "id", role: "superadmin", username: "fixture", passwordHash: await hashPassword(password) }
  t.mock.method(Admin, "findOne", () => ({ select: async () => ({ ...account }) }))
  let used
  const update = t.mock.method(Admin, "updateOne", async (filter, changes) => {
    const step = filter.$or[1].lastOtpStep.$lt
    assert.equal(step, changes.$set.lastOtpStep)
    if (used >= step) return { matchedCount: 0 }
    used = step
    return { matchedCount: 1 }
  })
  const code = otp.generate({ timestamp: now })
  const unlock = () => authenticate("fixture", password, "binding", code)
  assert.equal(await authenticate("fixture", randomUUID(), "binding", code), null)
  assert.equal(update.mock.callCount(), 0)
  const successes = (await Promise.all([unlock(), unlock()])).filter(Boolean)
  assert.equal(successes.length, 1)
  assert.equal(+successes[0].expires, now + 900000)
  assert.equal(await unlock(), null)
})

async function setup(t) {
  const rows = new Map()
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    uid: "operator", email: "operator@gmail.com", email_verified: true,
    auth_time: now, firebase: { sign_in_provider: "google.com" },
  }
  t.mock.method(getAuth(), "verifyIdToken", async () => claims)
  t.mock.method(GoogleAdmin, "findById", () => ({ select: async () => ({ createdAt: new Date(0) }) }))
  t.mock.method(AuthState, "exists", async ({ _id }) => rows.has(_id))
  t.mock.method(AuthState, "updateOne", async (filter, update) => {
    const row = rows.get(filter._id)
    if (update.$set) {
      if (row && filter.expires && row.expires > filter.expires.$lte) throw Object.assign(new Error(), { code: 11000 })
      rows.set(filter._id, update.$set)
      return { matchedCount: 1 }
    }
    if (row.count >= filter.count.$lt || row.expires <= filter.expires.$gt) return { matchedCount: 0 }
    row.count += update.$inc.count
    return { matchedCount: 1 }
  })
  const listener = createApp().listen(0, "127.0.0.1")
  await once(listener, "listening")
  t.after(() => listener.close())
  const send = (path, body, token = "initial") => fetch("http://127.0.0.1:" + listener.address().port + "/api/admin/" + path, {
    method: path === "session" ? "GET" : "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  return { send, claims, rows, now }
}

test("attempt budget follows verified identity across username changes, then reopens after expiry", async t => {
  const { send, claims, rows } = await setup(t)
  for (let i = 0; i < 5; i++) {
    assert.equal((await send("login", { username: String(i) })).status, 400)
  }
  const blocked = await send("login", { username: "changed" }, "refreshed")
  assert.equal(blocked.status, 429)
  assert.equal(blocked.headers.get("retry-after"), "900")
  claims.uid = "independent"
  assert.equal((await send("login", {})).status, 400)
  claims.uid = "operator"
  for (const row of rows.values()) row.expires = new Date(0)
  assert.equal((await send("login", {})).status, 400)
})

test("logout rejects replay and refreshed tokens from the same sign-in, and stale sessions fail", async t => {
  const { send, claims, now } = await setup(t)
  assert.equal((await send("session")).status, 200)
  assert.equal((await send("signout", { userId: "other" })).status, 400)
  assert.equal((await send("signout")).status, 204)
  assert.equal((await send("session")).status, 401)
  assert.equal((await send("session", undefined, "refreshed")).status, 401)
  claims.auth_time = now + 1
  assert.equal((await send("session")).status, 200)
  for (const time of [undefined, now + 120, now - maxAge]) {
    claims.auth_time = time
    assert.equal((await send("session")).status, 401)
  }
})

test("recovery responses conceal missing accounts and client cooldowns apply separately", () => {
  assert.equal(authNotice("reset", "auth/user-not-found"), recoveryNotice)
  assert.equal(authNotice("login", "auth/user-not-found"), authNotice("login", "auth/wrong-password"))
  for (const [kind, limit] of Object.entries({ login: 5, signup: 3, reset: 3, factor: 5 })) {
    for (let i = 0; i < limit; i++) assert.ok(allowAttempt(kind, 0))
    assert.equal(allowAttempt(kind, 899999), false)
    assert.ok(allowAttempt(kind, 900000))
    clearAttempts(kind)
  }
})
