import { hashPassword } from "./auth.js"
import { Secret, TOTP } from "otpauth"
import process from "node:process"
import { AuthState } from "./authState.js"
import { randomUUID } from "node:crypto"
import GoogleAdmin from "./models/GoogleAdmin.js"
import { getAuth } from "firebase-admin/auth"
import test from "node:test"
import assert from "node:assert/strict"
import express from "express"
import Admin from "./models/Admin.js"
import admins from "./routes/admins.js"
import issues from "./routes/Issues.js"
import reviews from "./routes/reviews.js"

test("admin session, permissions and logout without a database", async t => {
  const app = express()
  app.use(express.json())
  app.use("/admin", admins)
  app.use("/issues", issues)
  app.use("/reviews", reviews)
  const listener = app.listen(0, "127.0.0.1")
  await new Promise(resolve => listener.once("listening", resolve))
  t.after(() => listener.close())
  const otp = new TOTP({ secret: new Secret({ size: 20 }) })
  const prior = process.env.SUPER_ADMIN_TOTP_KEYS
  process.env.SUPER_ADMIN_TOTP_KEYS = JSON.stringify({ fixture: otp.secret.base32 })
  t.after(() => {
    if (prior === undefined) delete process.env.SUPER_ADMIN_TOTP_KEYS
    else process.env.SUPER_ADMIN_TOTP_KEYS = prior
  })
  const password = randomUUID()
  const example = { username: "fixture", _id: "test", role: "superadmin", passwordHash: await hashPassword(password) }
  t.mock.method(Admin, "findOne", query => query.username
    ? { select: async () => example }
    : query.tokenHash === example.tokenHash && example.expires > Date.now() ? example : null)
  t.mock.method(Admin, "exists", async query => query.tokenHash === example.tokenHash && example.expires > Date.now())
  t.mock.method(Admin, "updateOne", async (filter, update) => {
    assert.equal(filter.role, "superadmin")
    if (update.$set) {
      assert.equal(filter._id, example._id)
      assert.equal(filter.username, example.username)
      assert.equal(filter.passwordHash, example.passwordHash ?? null)
      assert.deepEqual(Object.keys(update.$set).sort(), ["expires", "lastOtpStep", "tokenHash"])
      assert.equal(filter.$or[1].lastOtpStep.$lt, update.$set.lastOtpStep)
      if (example.lastOtpStep >= update.$set.lastOtpStep) return { matchedCount: 0 }
      Object.assign(example, update.$set)
    } else assert.equal(filter.tokenHash, example.tokenHash)
    for (const key of Object.keys(update.$unset ?? {})) delete example[key]
    return { matchedCount: 1 }
  })
  const grants = new Set()
  t.mock.method(GoogleAdmin, "create", async ({ _id }) => grants.add(_id))
  let grantDate = new Date(1)
  t.mock.method(GoogleAdmin, "findById", email => ({ select: async () => grants.has(email) ? { createdAt: grantDate } : null }))
  t.mock.method(GoogleAdmin, "deleteOne", async ({ _id }) => ({ deletedCount: Number(grants.delete(_id)) }))
  t.mock.method(GoogleAdmin, "aggregate", async () => [{ items: [...grants].map(_id => ({ _id })), counts: [{ total: grants.size }] }])
  const claims = {
    uid: "resident", email: "Example@gmail.com", email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" }
  }
  t.mock.method(AuthState, "exists", async () => false)
  t.mock.method(AuthState, "updateOne", async () => ({ matchedCount: 1 }))
  t.mock.method(getAuth(), "verifyIdToken", async () => claims)
  let extra
  let token
  const send = (path, method = "GET", body) => fetch("http://127.0.0.1:" + listener.address().port + path, {
    method, headers: { ...(extra && { "X-Super-Admin": extra }), "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: JSON.stringify(body),
  })
  assert.equal((await send("/admin")).status, 404)
  assert.equal((await send("/issues/1", "DELETE")).status, 401)
  assert.equal((await send("/reviews/1", "DELETE", { role: "admin" })).status, 401)
  let clock = 1800000001000
  t.mock.method(Date, "now", () => clock)
  claims.auth_time = Math.floor(clock / 1000)
  const login = () => send("/admin/login", "POST", { username: "fixture", password, code: otp.generate({ timestamp: clock }) })
  assert.equal((await login()).status, 401)
  token = claims.uid
  const role = async () => (await (await send("/admin/session")).json()).role
  assert.equal(await role(), "user")
  assert.equal((await login()).status, 403)
  grants.add("example@gmail.com")
  claims.email_verified = false
  assert.equal((await login()).status, 403)
  claims.email_verified = true
  claims.firebase.sign_in_provider = "password"
  assert.equal((await login()).status, 403)
  claims.firebase.sign_in_provider = "google.com"
  assert.equal(await role(), "admin")
  assert.equal((await send("/admin/google")).status, 403)
  assert.equal((await send("/admin/google", "POST", { email: "another@gmail.com" })).status, 403)
  const result = await (await login()).json()
  assert.ok(result.token)
  assert.equal(result.passwordHash, undefined)
  assert.equal(example.password, undefined)
  extra = result.token
  assert.equal((await send("/admin/google")).status, 200)
  assert.equal((await send("/admin/google/example%40gmail.com", "DELETE")).status, 400)
  for (const extraFields of [{ role: "superadmin" }, { permissions: ["all"] }, { isAdmin: true }, { createdAt: 0 }]) {
    const denied = await send("/admin/google", "POST", { email: "Second@gmail.com", ...extraFields })
    assert.equal(denied.status, 400)
    assert.equal(grants.has("second@gmail.com"), false)
  }
  const added = await send("/admin/google", "POST", { email: "Second@gmail.com" })
  assert.equal(added.status, 201)
  assert.equal((await added.json()).role, "admin")
  claims.uid = "second"
  claims.email = "second@gmail.com"
  assert.equal(await role(), "admin")
  assert.equal((await send("/admin/google")).status, 403)
  // A second admin cannot reuse the first account's elevation to edit grants.
  assert.equal((await send("/admin/google/example%40gmail.com", "DELETE")).status, 403)
  assert.equal((await send("/admin/logout", "POST")).status, 403)
  assert.ok(grants.has("example@gmail.com"))
  claims.uid = "resident"
  claims.email = "example@gmail.com"
  assert.equal((await send("/admin/google/second%40gmail.com", "DELETE", { role: "admin" })).status, 400)
  assert.ok(grants.has("second@gmail.com"))
  assert.equal((await send("/admin/logout", "POST", { tokenHash: "other" })).status, 400)
  assert.equal((await send("/admin/google/second%40gmail.com", "DELETE")).status, 204)
  assert.equal((await send("/admin/logout", "POST")).status, 204)
  assert.equal((await send("/admin/google")).status, 403)
  assert.equal(await role(), "admin")
  clock += 30000
  extra = (await (await login()).json()).token
  grantDate = new Date(2)
  assert.equal((await send("/admin/google")).status, 403)
  clock += 30000
  extra = (await (await login()).json()).token
  example.expires = new Date(0)
  assert.equal((await send("/admin/google")).status, 403)
  grants.clear()
  assert.equal(await role(), "user")
  assert.equal((await send("/issues/1", "DELETE")).status, 403)
})

test("super admin unlock fails if role or password changed during verification", async t => {
  const otp = new TOTP({ secret: new Secret({ size: 20 }) })
  const prior = process.env.SUPER_ADMIN_TOTP_KEYS
  process.env.SUPER_ADMIN_TOTP_KEYS = JSON.stringify({ fixture: otp.secret.base32 })
  t.after(() => {
    if (prior === undefined) delete process.env.SUPER_ADMIN_TOTP_KEYS
    else process.env.SUPER_ADMIN_TOTP_KEYS = prior
  })
  const password = randomUUID()
  const account = { username: "fixture", _id: "test", role: "superadmin", passwordHash: await hashPassword(password) }
  t.mock.method(Admin, "findOne", () => ({ select: async () => account }))
  const save = t.mock.method(Admin, "updateOne", async () => ({ matchedCount: 0 }))
  const { authenticate } = await import("./auth.js")
  const instant = 1800000001000
  t.mock.method(Date, "now", () => instant)
  assert.equal(await authenticate(account.username, password, "session", otp.generate({ timestamp: instant })), null)
  assert.equal(save.mock.callCount(), 1)
  const { $or, ...scope } = save.mock.calls[0].arguments[0]
  assert.equal($or.length, 2)
  assert.deepEqual(scope, {
    _id: account._id, username: account.username, role: "superadmin", passwordHash: account.passwordHash,
  })
})
