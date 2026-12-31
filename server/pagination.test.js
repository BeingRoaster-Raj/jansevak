import { test } from "node:test"
import assert from "node:assert/strict"
import { pageOptions, readPage } from "./pagination.js"

test("pagination preserves legacy requests and bounds page sizes", () => {
  assert.equal(pageOptions({}), null)
  assert.deepEqual(pageOptions({ page: "2" }), { page: 2, limit: 6 })
  for (const invalid of [{ page: "0" }, { page: "2.5" }, { limit: "-1" }, { limit: "51" }]) {
    assert.equal(pageOptions(invalid), false)
  }
})

test("one aggregate per valid issue page, independent of page size", async () => {
  for (const limit of [1, 6, 50]) {
    const calls = []
    const model = {
      async aggregate(stages) {
        calls.push(stages)
        return [{ items: Array.from({ length: limit }, () => ({})), groups: [{ count: 100, unread: 7 }] }]
      },
    }
    const page = await readPage(model, { userId: "resident" }, { page: 2, limit }, { mine: true })
    assert.equal(calls.length, 1)
    assert.deepEqual(calls[0][0], { $match: { userId: "resident" } })
    assert.deepEqual(calls[0][1], { $sort: { updatedAt: -1, _id: -1 } })
    assert.deepEqual(calls[0][2].$facet.items, [{ $skip: limit }, { $limit: limit }, { $project: { photoData: 0, photoSize: 0 } }])
    assert.equal(page.unread, 7)
    assert.equal(page.total, 100)
    assert.equal(page.items.length, limit)
  }
})

test("rating filter only affects page items and total, not the histogram", async () => {
  let calls = 0
  const model = {
    async aggregate(stages) {
      calls++
      const { items, groups } = stages[2].$facet
      assert.deepEqual(items[0], { $match: { rating: 4 } })
      assert.deepEqual(groups, [{ $group: { _id: "$rating", count: { $sum: 1 } } }])
      return [{ items: [{ rating: 4 }], groups: [{ _id: 4, count: 1 }, { _id: 5, count: 99 }] }]
    },
  }
  const result = await readPage(model, {}, { page: 1, limit: 6 }, { rating: 4 })
  assert.equal(calls, 1)
  assert.equal(result.total, 1)
  assert.deepEqual(result.counts, { 4: 1, 5: 99 })
})

test("deleted public pages clamp without exposing private unread flags", async () => {
  let calls = 0
  const model = {
    async aggregate(stages) {
      calls++
      const hideUnread = { $project: { photoData: 0, photoSize: 0, statusUnread: 0 } }
      if (calls === 1) {
        assert.deepEqual(stages[2].$facet.items.at(-1), hideUnread)
        return [{ items: [], groups: [{ count: 7 }] }]
      }
      assert.deepEqual(stages.slice(2), [{ $skip: 6 }, { $limit: 6 }, hideUnread])
      return [{ title: "Last report" }]
    },
  }
  const page = await readPage(model, {}, { page: 3, limit: 6 })
  assert.equal(calls, 2)
  assert.deepEqual(page, { total: 7, page: 2, limit: 6, items: [{ title: "Last report" }] })
})
