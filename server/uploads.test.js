import { AuthState } from "./authState.js"
import assert from "node:assert/strict"
import { test } from "node:test"
import { once } from "node:events"
import { Buffer } from "node:buffer"
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { createApp } from "./app.js"
import sharp from "sharp"
import { getAuth } from "firebase-admin/auth"
import GoogleAdmin from "./models/GoogleAdmin.js"
import Issue from "./models/Issue.js"

const fixture = format => sharp({
  create: { width: 8, height: 6, channels: 3, background: "green" },
}).withExif({ IFD0: { Artist: "test" } }).toFormat(format).toBuffer()

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "jansevak-test-"))
  const app = createApp(dir)
  const linked = new Map(["123.png", "456.png", "456.svg", "456.html"].map(name => ["/uploads/" + name, "reader"]))
  const photos = new Map()
  t.mock.method(Issue, "aggregate", async () => [])
  t.mock.method(Issue, "findOne", ({ imageUrl, userId }) => ({
    select: async () => linked.has(imageUrl) && (userId === undefined || userId === linked.get(imageUrl))
      ? { photoData: photos.get(imageUrl) } : null,
  }))
  const server = app.listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(async () => {
    server.close()
    await rm(dir, { recursive: true, force: true })
  })
  const base = "http://127.0.0.1:" + server.address().port
  t.mock.method(AuthState, "exists", async () => false)
  t.mock.method(AuthState, "updateOne", async () => ({ matchedCount: 1 }))
  t.mock.method(getAuth(), "verifyIdToken", async uid => ({
    uid, email: uid + "@gmail.com", email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" },
  }))
  const grants = new Set(["manager@gmail.com"])
  t.mock.method(GoogleAdmin, "findById", email => ({
    select: async () => grants.has(email) ? { createdAt: new Date(1) } : null,
  }))
  t.mock.method(Issue.prototype, "save", async function () {
    if (this.userId === "db-failure") throw new Error("Mock database failure")
    if (this.imageUrl) {
      linked.set(this.imageUrl, this.userId)
      photos.set(this.imageUrl, this.photoData)
    }
    return this
  })
  function submit(uid, files = [], extra = {}) {
    const body = new FormData()
    for (const key of ["title", "description", "location"]) body.set(key, "sample")
    for (const [name, value] of Object.entries(extra)) body.set(name, value)
    for (const [bytes, type, name] of files) body.append("photo", new Blob([bytes], { type }), name)
    return fetch(base + "/api/issues", {
      method: "POST", body, headers: uid ? { Authorization: "Bearer " + uid } : {},
    })
  }
  function get(path, uid = "reader", method = "GET") {
    return fetch(base + path, { method, headers: uid ? { Authorization: "Bearer " + uid } : {} })
  }
  return { dir, submit, get, grants, linked }
}

test("geotags require a photo, stay outside EXIF and reject invalid coordinates", async t => {
  const { submit, get, dir } = await setup(t)
  const files = [[await fixture("png"), "image/png", "photo.png"]]
  const photoTag = "-12.3456,179.9999"
  assert.equal((await submit("tag", [], { photoTag })).status, 400)
  for (const value of ["91.0000,0.0000", "0.0000,-180.0001", "NaN,0", "0.12345,0.1234"]) {
    assert.equal((await submit("tag", files, { photoTag: value })).status, 400)
  }
  assert.deepEqual(await readdir(dir), [])
  const response = await submit("tag", files, { photoTag, category: "Other" })
  assert.equal(response.status, 200)
  const issue = await response.json()
  assert.equal(issue.photoTag, photoTag)
  assert.equal("photoData" in issue, false)
  assert.equal("photoSize" in issue, false)
  assert.deepEqual(await readdir(dir), [])
  const image = await get(issue.imageUrl, "tag")
  assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).exif, undefined)
})

test("valid photos are rewritten as private-metadata-free WebP with unique names", async t => {
  const { submit, get } = await setup(t)
  const names = new Set()
  for (const format of ["jpeg", "png", "webp"]) {
    const response = await submit("valid", [[await fixture(format), "image/" + format, "test." + format]])
    assert.equal(response.status, 200)
    const { imageUrl } = await response.json()
    assert.match(imageUrl, /^\/uploads\/[a-f0-9-]{36}\.webp$/)
    names.add(imageUrl)
    const image = await get(imageUrl, "valid")
    assert.equal(image.status, 200)
    assert.equal(image.headers.get("content-type"), "image/webp")
    assert.equal(image.headers.get("x-content-type-options"), "nosniff")
    assert.match(image.headers.get("content-security-policy"), /sandbox/)
    const info = await sharp(Buffer.from(await image.arrayBuffer())).metadata()
    assert.equal(info.format, "webp")
    assert.equal(info.exif, undefined)
  }
  assert.equal(names.size, 3)
})

test("rejects unauthorized, unsupported, mismatched, incomplete, multiple and oversized uploads", async t => {
  const { submit, dir } = await setup(t)
  const png = await fixture("png")
  const file = [png, "image/png", "photo.png"]
  assert.equal((await submit(null, [file])).status, 401)
  for (const invalid of [
    ["sample", "text/html", "sample.html"],
    ["sample", "image/svg+xml", "sample.svg"],
    [png, "image/png", "sample.html"],
    [png, "image/jpeg", "sample.jpg"],
    ["sample", "image/png", "sample.png"],
    [png.subarray(0, 12), "image/png", "sample.png"],
  ]) assert.equal((await submit("invalid", [invalid])).status, 415)
  assert.equal((await submit("invalid", [file, file])).status, 400)
  const big = [Buffer.alloc(5 * 1024 * 1024 + 1), "image/png", "sample.png"]
  assert.equal((await submit("invalid", [big])).status, 413)
  assert.deepEqual(await readdir(dir), [])
})

test("a full photo budget leaves text reports available", async t => {
  const { submit } = await setup(t)
  Issue.aggregate.mock.mockImplementation(async () => [{ bytes: 300 * 1024 ** 2 }])
  assert.equal((await submit("full", [[await fixture("png"), "image/png", "a.png"]])).status, 507)
  assert.equal((await submit("full")).status, 200)
})

test("a failed database save leaves no photo on disk", async t => {
  const { submit, dir } = await setup(t)
  t.mock.method(console, "error", () => {})
  assert.equal((await submit("db-failure", [[await fixture("jpeg"), "image/jpeg", "a.jpg"]])).status, 500)
  assert.deepEqual(await readdir(dir), [])
})

test("only validated legacy images can be read, and only as WebP", async t => {
  const { dir, get } = await setup(t)
  await writeFile(join(dir, "123.png"), await fixture("png"))
  await writeFile(join(dir, "124.png"), await fixture("png"))
  assert.equal((await get("/uploads/124.png")).status, 404)
  const response = await get("/uploads/123.png")
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("content-type"), "image/webp")
  for (const name of ["456.png", "456.html", "456.svg", "unsafe.webp"]) {
    await writeFile(join(dir, name), "not an image")
    assert.equal((await get("/uploads/" + name)).status, 404)
  }
  assert.equal((await get("/uploads/.webp-cache/validated/123.png")).status, 404)
})

test("report limits apply per signed-in user and no photo is required", async t => {
  const { submit } = await setup(t)
  for (let i = 0; i < 10; i++) assert.equal((await submit("limited")).status, 200)
  assert.equal((await submit("limited")).status, 429)
  assert.equal((await submit("other")).status, 200)
})

test("report photos require ownership or a current admin grant on GET and HEAD", async t => {
  const { get, submit, grants, linked, dir } = await setup(t)
  const png = await fixture("png")
  await writeFile(join(dir, "123.png"), png)
  const upload = async uid => (await (await submit(uid, [[png, "image/png", "photo.png"]])).json()).imageUrl
  const alice = await upload("alice")
  const bob = await upload("bob")
  assert.notEqual(alice, bob)
  for (const method of ["GET", "HEAD"]) {
    for (const [url, owner, other] of [[alice, "alice", "bob"], [bob, "bob", "alice"], ["/uploads/123.png", "reader", "bob"]]) {
      assert.equal((await get(url, null, method)).status, 401)
      const denied = await get(url + "?userId=" + owner + "&role=admin", other, method)
      assert.equal(denied.status, 404)
      assert.equal(denied.headers.get("content-type")?.includes("image/"), false)
      const allowed = await get(url, owner, method)
      assert.equal(allowed.status, 200)
      assert.match(allowed.headers.get("cache-control"), /no-store/)
      assert.equal((await get(url, "manager", method)).status, 200)
    }
  }
  grants.clear()
  assert.equal((await get(alice, "manager")).status, 404)
  linked.delete(alice)
  assert.equal((await get(alice, "alice")).status, 404)
})

test("multipart reports reject role, ownership and status fields before storing a photo", async t => {
  const { submit, dir } = await setup(t)
  const photo = [await fixture("png"), "image/png", "photo.png"]
  for (const key of ["role", "userId", "permissions", "status", "imageUrl", "photoData", "photoSize"]) {
    assert.equal((await submit("form-user", [photo], { [key]: "admin" })).status, 400)
  }
  assert.deepEqual(await readdir(dir), [])
})
