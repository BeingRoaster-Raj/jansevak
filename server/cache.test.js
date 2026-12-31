import { test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import process from "node:process"
import express from "express"
import { configureCache, createListCache, publicList } from "./cache.js"
import Review from "./models/Review.js"
import reviews from "./routes/reviews.js"
import issues from "./routes/Issues.js"

function fakeClient() {
  const keys = new Map()
  return {
    status: "ready",
    async get(key) { return keys.get(key) ?? null },
    async set(key, value, option, seconds) {
      if (option === "NX" && keys.has(key)) return null
      if (option === "EX") assert.equal(seconds, 60)
      keys.set(key, value)
      return "OK"
    },
  }
}

test("public pages and ratings are distinct, and writes invalidate all variants", async () => {
  const listCache = createListCache(fakeClient(), "test")
  const req = { app: { locals: { listCache } } }
  let loads = 0
  const read = (page, rating = 0) => publicList(req, "reviews", { page, limit: 6 }, async () => ++loads, rating)
  assert.equal(await read(1), 1)
  assert.equal(await read(1), 1)
  assert.equal(await read(2), 2)
  assert.equal(await read(2, 5), 3)
  await listCache.invalidate("issues")
  assert.equal(await read(2, 5), 3)
  await listCache.invalidate("reviews")
  assert.equal(await read(2, 5), 4)
  assert.equal(await read(1), 5)
})

test("an in-flight read cannot repopulate an invalidated page", async () => {
  const cache = createListCache(fakeClient(), "race")
  const started = Promise.withResolvers()
  const delayed = Promise.withResolvers()
  const old = cache.read("issues", "all", () => {
    started.resolve()
    return delayed.promise
  })
  await started.promise
  await cache.invalidate("issues")
  delayed.resolve(["old"])
  await old
  assert.deepEqual(await cache.read("issues", "all", async () => ["new"]), ["new"])
})

test("Redis failures bypass caching, retry invalidation and preserve database errors", async () => {
  const client = fakeClient()
  const cache = createListCache(client, "outage")
  let loads = 0
  const read = () => cache.read("issues", "all", async () => ++loads)
  assert.equal(await read(), 1)
  client.status = "reconnecting"
  await cache.invalidate("issues")
  assert.equal(await read(), 2)
  client.status = "ready"
  assert.equal(await read(), 3)
  assert.equal(await read(), 3)
  client.get = async () => { throw Error("offline") }
  assert.equal(await read(), 4)
  await assert.rejects(cache.read("reviews", "all", async () => { throw Error("database") }), /database/)
})

test("Redis integration: repeated public GETs hit Redis, private GETs require authentication",
  { skip: !process.env.TEST_REDIS_URL, timeout: 12000 }, async t => {
    const app = express()
    const prefix = "jansevak-test:" + randomUUID()
    const client = configureCache(app, process.env.TEST_REDIS_URL, prefix)
    t.after(() => client.disconnect())
    await once(client, "ready")
    app.use("/issues", issues)
    app.use("/reviews", reviews)
    const server = app.listen(0, "127.0.0.1")
    t.after(() => server.close())
    await once(server, "listening")
    const base = "http://127.0.0.1:" + server.address().port + "/issues"
    let queries = 0
    t.mock.method(Review, "aggregate", async () => [{
      items: [{ name: "Review " + ++queries }], groups: [{ _id: 5, count: 1 }],
    }])
    const get = async () => (await (await fetch(base.replace("/issues", "/reviews") + "?page=1")).json()).items[0].name
    assert.equal(await get(), "Review 1")
    assert.equal(await get(), "Review 1")
    const version = await client.get(prefix + ":reviews:version")
    const key = prefix + ":reviews:" + version + ":restricted:1:6:0"
    const ttl = await client.ttl(key)
    assert.ok(ttl > 0 && ttl <= 60)
    assert.equal((await fetch(base + "/mine?page=1")).status, 401)
    await app.locals.listCache.invalidate("reviews")
    assert.equal(await get(), "Review 2")
    await client.del(prefix + ":reviews:version")
    client.disconnect()
    assert.equal(await get(), "Review 3")
  })
