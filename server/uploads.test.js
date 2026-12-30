import assert from "node:assert/strict"
import { test } from "node:test"
import { once } from "node:events"
import { Buffer } from "node:buffer"
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import express from "express"
import sharp from "sharp"
import { getAuth } from "firebase-admin/auth"
import Issue from "./models/Issue.js"
import issues from "./routes/Issues.js"
import { reportImages } from "./reportImages.js"

const fixture = format => sharp({
  create: { width: 8, height: 6, channels: 3, background: "green" },
}).withExif({ IFD0: { Artist: "test" } }).toFormat(format).toBuffer()

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "jansevak-test-"))
  const app = express()
  app.locals.uploadDir = dir
  app.use("/issues", issues)
  app.use("/uploads", reportImages(dir))
  const server = app.listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(async () => {
    server.close()
    await rm(dir, { recursive: true, force: true })
  })
  const base = "http://127.0.0.1:" + server.address().port
  t.mock.method(getAuth(), "verifyIdToken", async uid => ({ uid }))
  t.mock.method(Issue.prototype, "save", async function () {
    if (this.userId === "db-failure") throw new Error("Mock database failure")
    return this
  })
  function submit(uid, files = []) {
    const body = new FormData()
    for (const key of ["title", "description", "location"]) body.set(key, "sample")
    for (const [bytes, type, name] of files) body.append("photo", new Blob([bytes], { type }), name)
    return fetch(base + "/issues", {
      method: "POST", body, headers: uid ? { Authorization: "Bearer " + uid } : {},
    })
  }
  return { dir, submit, get: path => fetch(base + path) }
}

test("valid photos are rewritten as private-metadata-free WebP with unique names", async t => {
  const { submit, get } = await setup(t)
  const names = new Set()
  for (const format of ["jpeg", "png", "webp"]) {
    const response = await submit("valid", [[await fixture(format), "image/" + format, "test." + format]])
    assert.equal(response.status, 200)
    const { imageUrl } = await response.json()
    assert.match(imageUrl, /^\/uploads\/[a-f0-9-]{36}\.webp$/)
    names.add(imageUrl)
    const image = await get(imageUrl)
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

test("a failed database save leaves no photo on disk", async t => {
  const { submit, dir } = await setup(t)
  t.mock.method(console, "error", () => {})
  assert.equal((await submit("db-failure", [[await fixture("jpeg"), "image/jpeg", "a.jpg"]])).status, 500)
  assert.deepEqual(await readdir(dir), [])
})

test("only validated legacy images can be read, and only as WebP", async t => {
  const { dir, get } = await setup(t)
  await writeFile(join(dir, "123.png"), await fixture("png"))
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
