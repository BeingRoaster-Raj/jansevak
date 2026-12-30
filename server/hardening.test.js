import test from "node:test"
import assert from "node:assert/strict"
import { readyKeys } from "./readiness.js"
import { adminList } from "./pagination.js"
import { checkCapacity, StorageFull } from "./reportImages.js"
import { authenticate } from "./auth.js"
import Admin from "./models/Admin.js"

test("production requires distinct valid authenticator seeds", () => {
  const seed = "A".repeat(32)
  for (const entry of [null, [], {}, { a: seed, b: seed }, { a: seed.slice(1) }, { " ": seed }]) {
    assert.equal(readyKeys(JSON.stringify(entry)), false)
  }
  assert.equal(readyKeys(JSON.stringify({ a: seed })), true)
})

test("an old plaintext field cannot authenticate a super admin", async t => {
  const value = "fixture"
  t.mock.method(Admin, "findOne", () => ({ select: () => ({ role: "superadmin", password: value }) }))
  assert.ok(!await authenticate("example", value, "fixture", "000000"))
})

test("storage reserve accounts for incoming bytes", () => {
  const disk = { bavail: 257, bsize: 1024 ** 2 }
  checkCapacity(disk, disk.bsize)
  assert.throws(() => checkCapacity(disk, disk.bsize + 1), StorageFull)
})

test("admin lists reject nested filters, excessive pages and control characters before querying", async () => {
  const list = adminList({}, ["title"])
  for (const query of [{ q: {} }, { q: "a\n" }, { q: "a".repeat(81) }, { limit: "51" }, { page: ["1"] }]) {
    let code
    await list({ query }, { status(n) { code = n; return this }, json() {} })
    assert.equal(code, 400)
  }
})
