import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import process from "node:process"
import mongoose from "mongoose"
import sharp from "sharp"
import { Secret, TOTP } from "otpauth"
import { getAuth } from "firebase-admin/auth"
import { createApp } from "./app.js"
import { collections, legacyCount } from "./readiness.js"
import { hashPassword } from "./auth.js"
import { reserveAttempt, AuthState } from "./authState.js"
import Admin from "./models/Admin.js"
import GoogleAdmin from "./models/GoogleAdmin.js"
import Issue from "./models/Issue.js"
import Review from "./models/Review.js"

const url = process.env.TEST_MONGO_URI
test("disposable MongoDB enforces atomic grants, OTP, budgets, deduplication, ownership and pagination",
  { skip: !url, timeout: 90000 }, async t => {
    assert.match(url, /^mongodb:\/\/127\.0\.0\.1:\d+\/$/, "Only disposable loopback databases allowed")
    mongoose.set("maxTimeMS", 5000)
    await mongoose.connect(url, { dbName: "test_" + randomUUID().replaceAll("-", ""), autoIndex: false })
    t.after(() => mongoose.disconnect())
    for (const model of collections) await model.createIndexes()
    const indexes = await AuthState.listIndexes()
    assert.ok(indexes.some(index => index.expireAfterSeconds === 0))
    const otp = new TOTP({ secret: new Secret({ size: 20 }) })
    process.env.SUPER_ADMIN_TOTP_KEYS = JSON.stringify({ fixture: otp.secret.base32 })
    const password = randomUUID()
    const db = mongoose.connection.db
    await Admin.collection.insertOne({ username: "fixture", role: "superadmin", password })
    assert.equal(await legacyCount(db), 1)
    await Admin.collection.updateOne({ username: "fixture" }, {
      $set: { passwordHash: await hashPassword(password) }, $unset: { password: 1 },
    })
    assert.equal(await legacyCount(db), 0)
    await GoogleAdmin.create({ _id: "manager@gmail.com" })
    const start = Math.floor(Date.now() / 1000)
    t.mock.method(getAuth(), "verifyIdToken", async uid => ({
      uid, email: uid + "@gmail.com", email_verified: true, auth_time: start,
      firebase: { sign_in_provider: "google.com" },
    }))
    const app = createApp()
    const log = []
    app.locals.auditSink = record => log.push(record)
    const server = app.listen(0, "127.0.0.1")
    await once(server, "listening")
    t.after(() => server.close())
    const send = (uid, path, body, token, method = body ? "POST" : "GET") =>
      fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
        method, body: JSON.stringify(body),
        headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json", ...(token && { "X-Super-Admin": token }) },
      })

    const attempts = await Promise.all(Array.from({ length: 4 }, () => reserveAttempt("shared", "one", 2)))
    assert.equal(attempts.filter(Boolean).length, 2)
    const report = { title: "Street [2]", description: "Repair", location: "Private address" }
    const writes = await Promise.all([send("alice", "issues", report), send("alice", "issues", { ...report, title: " STREET  [2] " })])
    assert.deepEqual(writes.map(r => r.status).sort(), [200, 409])
    assert.equal((await send("bob", "issues", report)).status, 200)
    assert.equal(await Issue.countDocuments({ userId: "alice" }), 1)
    assert.equal((await (await send("alice", "issues/mine?page=1")).json()).total, 1)
    const page = await (await send("manager", "admin/issues?limit=1&page=2&q=%5B2%5D")).json()
    assert.equal(page.items.length, 1)
    assert.equal(page.total, 2)
    assert.equal(page.items[0].userId, undefined)
    assert.equal((await send("alice", "admin/issues")).status, 403)
    const status = await send("manager", "issues/" + page.items[0]._id + "/status", { status: "Completed" }, null, "PATCH")
    assert.equal((await status.json()).status, "Completed")
    await Review.create({ name: "A", userId: "alice", rating: 5, review: "Helpful" })
    const reviews = await (await send("manager", "admin/reviews?q=help")).json()
    assert.equal(reviews.items[0].rating, 5)
    assert.equal((await send("bob", "reviews/" + reviews.items[0]._id, { review: "Other" }, null, "PUT")).status, 404)
    if (Date.now() % 30000 > 24000) await new Promise(resolve => setTimeout(resolve, 31000 - Date.now() % 30000))
    const credentials = { username: "fixture", password, code: otp.generate() }
    const unlocks = await Promise.all([send("manager", "admin/login", credentials), send("manager", "admin/login", credentials)])
    assert.deepEqual(unlocks.map(r => r.status).sort(), [200, 401])
    const { token } = await unlocks.find(r => r.ok).json()
    assert.equal((await send("manager", "admin/google", { email: "second@gmail.com" }, token)).status, 201)
    const admins = await (await send("manager", "admin/google?q=second", undefined, token)).json()
    assert.deepEqual(admins.items.map(row => row.username), ["second@gmail.com"])
    assert.equal((await send("second", "admin/google", undefined, token)).status, 403)
    assert.ok(log.length >= 4)
    for (const value of [password, token, "second@gmail.com", report.location, "manager@gmail.com"]) {
      assert.equal(log.some(line => line.includes(value)), false)
    }
    const form = new FormData()
    for (const [key, value] of Object.entries(report)) form.set(key, value)
    const png = await sharp({ create: { width: 8, height: 6, channels: 3, background: "green" } }).png().toBuffer()
    form.set("photo", new Blob([png], { type: "image/png" }), "sample.png")
    const headers = { Authorization: "Bearer resident" }
    const saved = await fetch("http://127.0.0.1:" + server.address().port + "/api/issues", {
      method: "POST", body: form, headers,
    })
    assert.equal(saved.status, 200)
    const issue = await saved.json()
    assert.ok(issue.imageUrl && !("photoData" in issue))
    const fresh = createApp("empty-" + randomUUID()).listen(0, "127.0.0.1")
    await once(fresh, "listening")
    t.after(() => fresh.close())
    const photoUrl = "http://127.0.0.1:" + fresh.address().port + issue.imageUrl
    const image = await fetch(photoUrl, { headers })
    assert.equal(image.status, 200)
    assert.equal((await sharp(await image.arrayBuffer()).metadata()).format, "webp")
    assert.equal((await fetch(photoUrl, { headers: { Authorization: "Bearer bob" } })).status, 404)
    for (const path of ["issues/mine", "issues/mine?page=1", "admin/issues"]) {
      const result = await send(path.startsWith("admin") ? "manager" : "resident", path)
      assert.equal(result.status, 200)
      const body = await result.text()
      assert.ok(body.includes(issue.imageUrl))
      assert.doesNotMatch(body, /photoData|photoSize/)
    }
    assert.equal((await send("manager", "issues/" + issue._id, undefined, null, "DELETE")).status, 204)
    assert.equal((await fetch(photoUrl, { headers })).status, 404)
    assert.equal((await send("manager", "admin/signout", {})).status, 204)
    assert.equal((await send("manager", "admin/google", undefined, token)).status, 401)
  })
