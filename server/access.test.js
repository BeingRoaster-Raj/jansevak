import { AuthState } from "./authState.js"
import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import { getAuth } from "firebase-admin/auth"
import { createApp } from "./app.js"
import { protectedRoutes } from "./access.js"
import GoogleAdmin from "./models/GoogleAdmin.js"
import Admin from "./models/Admin.js"
import Issue from "./models/Issue.js"
import Review from "./models/Review.js"

const id = "123456789abcdef012345678"
const elevated = [
  ["GET", "/api/admin/google"],
  ["POST", "/api/admin/google"],
  ["DELETE", "/api/admin/google/other%40gmail.com"],
  ["POST", "/api/admin/logout"],
]
const privileged = [
  ...elevated,
  ["POST", "/api/admin/login"],
  ["GET", "/api/admin/issues"],
  ["GET", "/api/admin/reviews"],
  ["DELETE", "/api/issues/" + id],
  ["PATCH", "/api/issues/" + id + "/status"],
]
const protectedEndpoints = [
  ...privileged,
  ["GET", "/api/admin/session"],
  ["POST", "/api/admin/signout"],
  ["GET", "/api/issues"],
  ["GET", "/api/issues/mine"],
  ["GET", "/api/issues/count/alice"],
  ["POST", "/api/issues"],
  ["PATCH", "/api/issues/" + id + "/read"],
  ["POST", "/api/reviews"],
  ["PUT", "/api/reviews/" + id],
  ["DELETE", "/api/reviews/" + id],
  ["GET", "/uploads/123.png"],
  ["HEAD", "/uploads/123.png"],
]

async function setup(t) {
  const app = createApp()
  const listener = app.listen(0, "127.0.0.1")
  await once(listener, "listening")
  t.after(() => listener.close())
  const grants = new Set(["manager@gmail.com"])
  t.mock.method(AuthState, "exists", async () => false)
  t.mock.method(AuthState, "updateOne", async () => ({ matchedCount: 1 }))
  t.mock.method(getAuth(), "verifyIdToken", async (token) => {
    if (token === "invalid") throw new Error("Invalid test identity")
    return {
      uid: token === "missing" ? undefined : token,
      email_verified: true,
      email: token + "@gmail.com",
      auth_time: Math.floor(Date.now() / 1000),
      firebase: { sign_in_provider: token === "anonymous" ? "anonymous" : "google.com" },
    }
  })
  t.mock.method(GoogleAdmin, "findById", (email) => ({
    select: async () => {
      if (email === "offline@gmail.com") throw new Error("private database error")
      return grants.has(email) ? { createdAt: new Date(1) } : null
    },
  }))
  t.mock.method(Admin, "exists", async () => false)
  function send(method, path, uid, body, extra = {}) {
    return fetch("http://127.0.0.1:" + listener.address().port + path, {
      method,
      headers: {
        ...(uid && { Authorization: "Bearer " + uid }),
        "Content-Type": "application/json",
        ...extra,
      },
      body: body && JSON.stringify(body),
    })
  }
  return { send, grants, app }
}

test("unclassified handlers cannot register and unknown routes fail closed", async (t) => {
  for (const policy of [undefined, "invalid", "constructor", "reviews"]) {
    assert.throws(() => protectedRoutes((route) => route("get", "/future", policy, () => {})))
  }
  const { send } = await setup(t)
  for (const path of ["/unknown", "/api/unknown", "/api/admin/unknown", "/api/issues/unknown"]) {
    assert.equal((await send("GET", path, "manager")).status, 404)
  }
  assert.equal((await send("GET", "/")).status, 200)
})

test("every protected endpoint rejects missing and invalid Firebase credentials", async (t) => {
  const { send, app } = await setup(t)
  let reads = 0
  app.locals.listCache = {
    read: () => {
      reads++
    },
  }
  for (const [method, path] of protectedEndpoints) {
    for (const uid of [null, "invalid"]) {
      const result = await send(method, path, uid)
      assert.equal(result.status, 401, method + " " + path)
    }
  }
  for (const uid of ["anonymous", "missing"]) {
    assert.equal((await send("GET", "/api/issues/mine", uid)).status, 401)
  }
  assert.equal(reads, 0)
})

test("resident role hints never authorize admin actions, and admin does not imply super admin", async (t) => {
  const { send, grants } = await setup(t)
  for (const [method, path] of privileged) {
    const body = method === "GET" ? undefined : { role: "superadmin", userId: "manager" }
    const result = await send(method, path + "?role=admin", "alice", body, { "X-Role": "admin" })
    assert.equal(result.status, 403, method + " " + path)
  }
  for (const [method, path] of elevated) {
    assert.equal((await send(method, path, "manager")).status, 403)
    assert.equal(
      (await send(method, path, "manager", null, { "X-Super-Admin": "jsv_" + "0".repeat(64) })).status,
      403,
    )
  }
  for (const model of [Issue, Review]) {
    t.mock.method(model, "aggregate", async () => [{ items: [], counts: [] }])
  }
  assert.equal((await send("GET", "/api/admin/issues", "manager")).status, 200)
  assert.equal((await send("GET", "/api/admin/reviews", "manager")).status, 200)
  grants.clear()
  assert.equal((await send("GET", "/api/admin/issues", "manager")).status, 403)
  const unavailable = await send("GET", "/api/admin/issues", "offline")
  assert.equal(unavailable.status, 503)
  assert.doesNotMatch(await unavailable.text(), /private database error/)
})

test("only the owner can fetch counts and change their notification state", async (t) => {
  const { send } = await setup(t)
  t.mock.method(Issue, "countDocuments", async (filter) => {
    assert.deepEqual(filter, { userId: "alice" })
    return 2
  })
  assert.equal((await send("GET", "/api/issues/count/alice", "bob")).status, 403)
  assert.equal((await send("GET", "/api/issues/count/alice", "manager")).status, 403)
  assert.deepEqual(await (await send("GET", "/api/issues/count/alice", "alice")).json(), { contributions: 2 })
  t.mock.method(Issue, "updateOne", async (filter) => ({ matchedCount: Number(filter.userId === "alice") }))
  const body = { statusChangedAt: new Date().toISOString() }
  assert.equal((await send("PATCH", "/api/issues/" + id + "/read", "bob", body)).status, 409)
  assert.equal((await send("PATCH", "/api/issues/" + id + "/read", "alice", body)).status, 204)
  t.mock.method(Issue, "aggregate", async (stages) => {
    assert.deepEqual(stages[0], { $match: { userId: "bob" } })
    return [{ items: [], groups: [] }]
  })
  const mine = await send("GET", "/api/issues/mine?page=1&userId=alice", "bob")
  assert.equal(mine.status, 200)
  assert.equal((await mine.json()).unread, 0)
})

test("review ownership is enforced on writes and private IDs never appear in the public feed", async (t) => {
  const { send, app } = await setup(t)
  const review = { _id: id, userId: "alice", name: "A", review: "Helpful", rating: 5 }
  let cached
  app.locals.listCache = {
    async read(resource, variant, load) {
      return (cached ??= await load())
    },
    async invalidate() {
      cached = undefined
    },
  }
  t.mock.method(Review, "aggregate", async () => [{ items: [review], groups: [{ _id: 5, count: 1 }] }])
  for (const uid of [null, "alice", "bob", "manager", null]) {
    const response = await send("GET", "/api/reviews?page=1", uid)
    const [item] = (await response.json()).items
    assert.equal(item.userId, undefined)
    assert.equal(item.canManage, ["alice", "manager"].includes(uid))
  }
  assert.equal((await send("GET", "/api/reviews", "invalid")).status, 401)
  t.mock.method(Review, "create", async (input) => {
    assert.equal(input.userId, "bob")
    assert.equal(input.role, undefined)
    return input
  })
  assert.equal((await send("POST", "/api/reviews", "bob", { ...review, role: "admin" })).status, 400)
  assert.equal((await send("POST", "/api/reviews", "bob", { name: "A", review: "Helpful", rating: 5 })).status, 200)
  for (const [method, operation] of [
    ["PUT", "findOneAndUpdate"],
    ["DELETE", "findOneAndDelete"],
  ]) {
    let actor
    t.mock.method(Review, operation, async (filter, update) => {
      assert.deepEqual(filter, actor === "manager" ? { _id: id } : { _id: id, userId: actor })
      if (method === "PUT") assert.deepEqual(update, { $set: { review: "Edited" } })
      return actor === "bob" ? null : review
    })
    for (actor of ["bob", "alice", "manager"]) {
      const path = "/api/reviews/" + id
      assert.equal((await send(method, path, actor, { role: "admin", review: "Edited", userId: "alice" })).status, 400)
      const response = await send(method, path, actor, method === "PUT" ? { review: "Edited" } : undefined)
      assert.equal(response.status, actor === "bob" ? 404 : 200)
    }
  }
})

test("shared issue results omit reporter IDs and private flags, including on cache hits", async (t) => {
  const { send, app } = await setup(t)
  let cached
  app.locals.listCache = {
    async read(resource, variant, load) {
      assert.match(variant, /^summary:/)
      if (!cached) {
        // Match Redis serialization, including omission of undefined fields.
        cached = JSON.parse(JSON.stringify(await load()))
        assert.deepEqual(cached.items, [{ _id: id, title: "Road" }])
        return cached
      }
      return { ...cached, items: [{ ...cached.items[0], location: "Stale private value", photoTag: "1.0000,2.0000" }] }
    },
  }
  t.mock.method(Issue, "aggregate", async () => [
    {
      items: [{
        _id: id, title: "Road", userId: "alice", statusUnread: true,
        location: "Exact GPS", description: "Private details", imageUrl: "/uploads/123.png", photoTag: "1.0000,2.0000",
      }],
      groups: [{ count: 1 }],
    },
  ])
  for (const uid of ["alice", "bob"]) {
    const response = await send("GET", "/api/issues?page=1", uid)
    assert.match(response.headers.get("cache-control"), /no-store/)
    assert.deepEqual((await response.json()).items, [{ _id: id, title: "Road" }])
  }
  assert.equal((await send("GET", "/api/issues?page=1")).status, 401)
})

test("invalid object identifiers are rejected after access checks and before database writes", async t => {
  const { send } = await setup(t)
  for (const [method, path, actor] of [
    ["PUT", "/api/reviews/bad", "alice"],
    ["DELETE", "/api/reviews/bad", "alice"],
    ["PATCH", "/api/issues/bad/read", "alice"],
    ["PATCH", "/api/issues/bad/status", "manager"],
    ["DELETE", "/api/issues/bad", "manager"],
  ]) {
    assert.equal((await send(method, path)).status, 401)
    if (actor === "manager") assert.equal((await send(method, path, "alice")).status, 403)
    assert.equal((await send(method, path, actor, { review: "Edit", status: "Completed" })).status, 400)
  }
})

test("report list, pagination fallback and unread writes stay scoped across account switches", async t => {
  const { send } = await setup(t)
  const when = new Date().toISOString()
  const rows = [
    { _id: id, userId: "alice", location: "Alice address", statusUnread: true },
    { _id: "a".repeat(24), userId: "bob", location: "Bob address", statusUnread: true },
  ]
  const find = filter => rows.filter(row => row.userId === filter.userId)
  t.mock.method(Issue, "find", filter => ({ select: () => ({ limit: () => ({ sort: () => find(filter) }) }) }))
  t.mock.method(Issue, "aggregate", async stages => {
    const own = find(stages[0].$match)
    const facet = stages.at(-1).$facet
    if (!facet) return own
    const offset = facet.items.find(stage => "$skip" in stage).$skip
    return [{ items: own.slice(offset), groups: [{ count: own.length, unread: own.filter(r => r.statusUnread).length }] }]
  })
  t.mock.method(Issue, "updateOne", async (filter, update) => {
    const row = find(filter).find(r => r._id === filter._id)
    if (row) Object.assign(row, update.$set)
    return { matchedCount: Number(Boolean(row)) }
  })
  for (const [own, other] of [rows, [...rows].reverse()]) {
    for (const suffix of ["", "&page=1", "&page=99"]) {
      const resp = await send("GET", "/api/issues/mine?userId=" + other.userId + suffix, own.userId)
      assert.equal(resp.status, 200)
      const page = await resp.json()
      assert.deepEqual(suffix ? page.items : page, [own])
      if (suffix) assert.equal(page.total, 1)
    }
    const path = "/api/issues/" + other._id + "/read"
    for (const actor of [own.userId, "manager"]) {
      const result = await send("PATCH", path, actor, { _id: own._id, userId: other.userId, statusChangedAt: when })
      assert.equal(result.status, 400)
      assert.equal((await send("PATCH", path, actor, { statusChangedAt: when })).status, 409)
    }
    assert.equal(other.statusUnread, true)
  }
  assert.equal((await send("PATCH", "/api/issues/" + id + "/read", "alice", { statusChangedAt: when })).status, 204)
  assert.deepEqual(rows.map(row => row.statusUnread), [false, true])
})

test("only current admins can delete the exact report identified in the route", async t => {
  const { send, grants } = await setup(t)
  const other = "b".repeat(24)
  const rows = new Set([id, other])
  t.mock.method(Issue, "findByIdAndDelete", async key => rows.delete(key) ? { _id: key } : null)
  const remove = actor => send("DELETE", "/api/issues/" + id, actor)
  assert.equal((await send("DELETE", "/api/issues/" + id, "manager", { _id: other, userId: "alice" })).status, 400)
  for (const actor of ["alice", "bob"]) assert.equal((await remove(actor)).status, 403)
  assert.equal(rows.size, 2)
  assert.equal((await remove("manager")).status, 204)
  assert.deepEqual([...rows], [other])
  assert.equal((await remove("manager")).status, 404)
  grants.clear()
  assert.equal((await send("DELETE", "/api/issues/" + other, "manager")).status, 403)
  assert.ok(rows.has(other))
})

test("registration and profile claims cannot assign roles or permissions", async t => {
  const { send, grants } = await setup(t)
  const identity = {
    uid: "new-user", email: "manager@gmail.com", email_verified: true, auth_time: Math.floor(Date.now() / 1000),
    firebase: { sign_in_provider: "password" },
    name: "Super Admin", picture: "admin", role: "superadmin", admin: true,
    permissions: ["manageAdmins"], isAdmin: true,
  }
  t.mock.method(getAuth(), "verifyIdToken", async () => identity)
  const session = async () => {
    const res = await send("GET", "/api/admin/session?role=admin", "new-user", undefined, { "X-Role": "admin" })
    assert.equal(res.status, 200)
    return res.json()
  }
  for (const [provider, verified, email] of [
    ["password", true, "manager@gmail.com"],
    ["facebook.com", true, "manager@gmail.com"],
    ["google.com", false, "manager@gmail.com"],
    ["google.com", true, "resident@gmail.com"],
  ]) {
    identity.firebase.sign_in_provider = provider
    identity.email_verified = verified
    identity.email = email
    assert.deepEqual(await session(), { privateReports: true, userId: identity.uid, role: "user" })
    assert.equal((await send("GET", "/api/admin/issues", "new-user")).status, 403)
  }
  identity.email = "manager@gmail.com"
  assert.deepEqual(await session(), { privateReports: true, userId: identity.uid, role: "admin", username: identity.email })
  assert.equal((await send("GET", "/api/admin/google", "new-user")).status, 403)
  grants.clear()
  assert.deepEqual(await session(), { privateReports: true, userId: identity.uid, role: "user" })
  identity.firebase.tenant = "foreign"
  assert.equal((await send("GET", "/api/admin/session", "new-user")).status, 401)
})

test("no local sign-up, profile, or role update route can assign privileges", async t => {
  const { send, grants } = await setup(t)
  for (const [method, path] of [
    ["POST", "/api/register"], ["POST", "/api/admin/register"],
    ["PATCH", "/api/profile"], ["PUT", "/api/users/alice"],
    ["PATCH", "/api/admin/session"], ["PATCH", "/api/admin/google/alice%40gmail.com"],
  ]) {
    for (const actor of [null, "alice", "manager"]) {
      assert.equal((await send(method, path, actor, { role: "superadmin", permissions: ["all"] })).status, 404)
    }
  }
  assert.deepEqual([...grants], ["manager@gmail.com"])
  assert.throws(() => protectedRoutes(route => route("post", "/profile", "account", () => {})), /field policy/)
})

test("privileged fields fail before any write, including on admin requests", async t => {
  const { send } = await setup(t)
  const calls = [
    t.mock.method(Admin, "findOne", () => null),
    t.mock.method(Issue, "findOneAndUpdate", async () => null),
    t.mock.method(Review, "create", async () => null),
    t.mock.method(Issue.prototype, "save", async () => null),
  ]
  const report = { title: "Street", location: "Road", description: "Repair" }
  for (const [method, path, actor, fields] of [
    ["POST", "/api/admin/login", "manager", { username: "fixture", password: "test" }],
    ["PATCH", "/api/issues/" + id + "/status", "manager", { status: "Completed" }],
    ["POST", "/api/issues", "alice", report],
    ["POST", "/api/reviews", "alice", { name: "User", review: "Review", rating: 4 }],
  ]) {
    for (const key of ["role", "permissions", "isAdmin", "userId", "passwordHash", "tokenHash", "expires", "canManage", "statusUnread", "__proto__"]) {
      assert.equal((await send(method, path, actor, { ...fields, [key]: "admin" })).status, 400, path + " " + key)
    }
  }
  const invalid = await send("POST", "/api/admin/login", "manager", { username: { role: "admin" }, password: "test" })
  assert.equal(invalid.status, 400)
  for (const call of calls) assert.equal(call.mock.callCount(), 0)
})

test("model safeguards preserve role and ownership on existing records", () => {
  const admin = Admin.hydrate({ role: "admin", username: "fixture" })
  admin.role = "superadmin"
  assert.equal(admin.role, "admin")
  for (const model of [Issue, Review]) {
    const record = model.hydrate({ userId: "alice" })
    record.userId = "bob"
    assert.equal(record.userId, "alice")
  }
  assert.throws(() => new GoogleAdmin({ _id: "example@gmail.com", role: "superadmin" }), { name: "StrictModeError" })
})
