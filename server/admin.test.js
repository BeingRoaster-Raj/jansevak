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
  const example = { username: "fixture", _id: "test", role: "superadmin", password: "sample only", save: async () => {} }
  t.mock.method(Admin, "findOne", query => query.username
    ? { select: async () => example }
    : query.tokenHash === example.tokenHash && example.expires > new Date() ? example : null)
  t.mock.method(Admin, "exists", async query => query.tokenHash === example.tokenHash && example.expires > new Date())
  t.mock.method(Admin, "updateOne", async () => { delete example.tokenHash })
  const grants = new Set()
  t.mock.method(GoogleAdmin, "create", async ({ _id }) => grants.add(_id))
  t.mock.method(GoogleAdmin, "exists", async ({ _id }) => grants.has(_id))
  t.mock.method(GoogleAdmin, "deleteOne", async ({ _id }) => ({ deletedCount: Number(grants.delete(_id)) }))
  t.mock.method(GoogleAdmin, "find", () => ({ select: () => ({ sort: () => [...grants].map(_id => ({ _id })) }) }))
  const claims = {
    uid: "resident", email: "Example@gmail.com", email_verified: true, firebase: { sign_in_provider: "google.com" }
  }
  t.mock.method(getAuth(), "verifyIdToken", async () => claims)
  let extra
  let token
  const send = (path, method = "GET", body) => fetch("http://127.0.0.1:" + listener.address().port + path, {
    method, headers: { ...(extra && { "X-Super-Admin": extra }), "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: JSON.stringify(body),
  })
  assert.equal((await send("/admin")).status, 401)
  assert.equal((await send("/issues/1", "DELETE")).status, 401)
  assert.equal((await send("/reviews/1", "DELETE", { role: "admin" })).status, 401)
  const login = () => send("/admin/login", "POST", { username: "fixture", password: "sample only" })
  assert.equal((await login()).status, 401)
  token = "fixture-google"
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
  const added = await send("/admin/google", "POST", { email: "Second@gmail.com", role: "superadmin" })
  assert.equal(added.status, 201)
  assert.equal((await added.json()).role, "admin")
  claims.uid = "second"
  claims.email = "second@gmail.com"
  assert.equal(await role(), "admin")
  assert.equal((await send("/admin/google")).status, 403)
  claims.uid = "resident"
  claims.email = "example@gmail.com"
  assert.equal((await send("/admin/google/second%40gmail.com", "DELETE")).status, 204)
  assert.equal((await send("/admin/logout", "POST")).status, 204)
  assert.equal((await send("/admin/google")).status, 403)
  assert.equal(await role(), "admin")
  extra = (await (await login()).json()).token
  example.expires = new Date(0)
  assert.equal((await send("/admin/google")).status, 403)
  grants.clear()
  assert.equal(await role(), "user")
  assert.equal((await send("/issues/1", "DELETE")).status, 403)
})
