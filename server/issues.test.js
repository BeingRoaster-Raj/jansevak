import { AuthState } from "./authState.js"
import { test } from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import express from "express"
import { getAuth } from "firebase-admin/auth"
import issues from "./routes/Issues.js"
import Issue from "./models/Issue.js"
import GoogleAdmin from "./models/GoogleAdmin.js"

test("report status and owner notifications", async t => {
  const app = express()
  app.use(express.json())
  app.use("/issues", issues)
  const listener = app.listen(0, "127.0.0.1")
  await once(listener, "listening")
  t.after(() => listener.close())
  const base = "http://127.0.0.1:" + listener.address().port + "/issues"
  const send = (path, uid, body) => fetch(base + path, {
    method: !body ? "GET" : path ? "PATCH" : "POST",
    headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

  t.mock.method(AuthState, "exists", async () => false)
  t.mock.method(AuthState, "updateOne", async () => ({ matchedCount: 1 }))
  t.mock.method(getAuth(), "verifyIdToken", async uid => ({
    uid, email: uid + "@gmail.com", email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" },
  }))
  t.mock.method(GoogleAdmin, "findById", email => ({ select: async () => email === "manager@gmail.com" ? { createdAt: new Date(1) } : null }))
  let saved
  t.mock.method(Issue.prototype, "save", async function () { saved = this.toObject(); return this })
  t.mock.method(Issue, "findOneAndUpdate", async (query, update) => {
    if (query._id !== String(saved._id) || query.status.$ne === saved.status) return null
    return Object.assign(saved, update.$set)
  })
  t.mock.method(Issue, "findById", async () => saved)
  t.mock.method(Issue, "find", query => ({ select: () => ({ limit: () => ({
    sort: () => query.userId === saved.userId ? [saved] : [],
  }) }) }))
  t.mock.method(Issue, "updateOne", async (query, update) => {
    const match = query.userId === saved.userId && +query.statusChangedAt === +saved.statusChangedAt
    if (match) Object.assign(saved, update.$set)
    return { matchedCount: Number(match) }
  })

  const rejected = await send("", "author", {
    title: "Sample", description: "Mock", location: "Test", status: "Completed", userId: "other",
  })
  assert.equal(rejected.status, 400)
  assert.equal(saved, undefined)
  const created = await send("", "author", { title: "Sample", description: "Mock", location: "Test" })
  assert.equal(created.status, 200)
  assert.equal(saved.status, "Initiated")
  assert.equal(saved.userId, "author")
  assert.equal(saved.statusUnread, false)
  const path = "/" + saved._id
  const change = (status, uid = "manager") => send(path + "/status", uid, { status })
  assert.equal((await change("Completed", "author")).status, 403)
  assert.equal((await change("invalid")).status, 400)
  assert.equal((await change("In the process")).status, 200)
  assert.equal(saved.status, "In the process")
  assert.equal(saved.statusUnread, true)
  assert.deepEqual(await (await send("/mine", "other")).json(), [])
  const [mine] = await (await send("/mine", "author")).json()
  assert.equal(mine.status, "In the process")
  assert.equal((await change("Completed")).status, 200)
  const read = (uid, statusChangedAt) => send(path + "/read", uid, { statusChangedAt })
  assert.equal((await read("author", mine.statusChangedAt)).status, 409)
  assert.equal((await read("other", saved.statusChangedAt)).status, 409)
  assert.equal(saved.statusUnread, true)
  assert.equal((await read("author", saved.statusChangedAt)).status, 204)
  assert.equal(saved.statusUnread, false)
  await change("Completed")
  assert.equal(saved.statusUnread, false)
  await change("Initiated")
  assert.equal(saved.status, "Initiated")
  assert.equal(saved.statusUnread, true)
})
