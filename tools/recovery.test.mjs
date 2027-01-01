import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import vm from "node:vm"
import { failureKind, bounded, httpError } from "../src/recovery/failure.js"
import { artwork } from "../src/recovery/view.js"

test("transport and HTTP failures have separate recovery paths", () => {
  for (const [status, expected] of [
    [403, "forbidden"],
    [404, "missing"],
    [500, "broken"],
    [502, "unavailable"],
    [503, "unavailable"],
    [504, "unavailable"],
  ]) {
    assert.equal(failureKind(httpError({ status })), expected)
  }
  assert.equal(failureKind(new TypeError("Failed to fetch")), "unavailable")
  assert.equal(failureKind(new DOMException("", "TimeoutError")), "unavailable")
  assert.equal(failureKind(new SyntaxError()), "broken")
})

test("form validation, credentials, conflicts, upload limits and cancellations stay local", () => {
  for (const status of [400, 401, 409, 413, 415, 429, 507]) assert.equal(failureKind({ status }), null)
  assert.equal(failureKind(new DOMException("", "AbortError")), null)
})

test("cancelling a token wait never continues with a late result", async () => {
  let resolve
  const pending = new Promise((done) => {
    resolve = done
  })
  const controller = new AbortController()
  const task = bounded(pending, controller.signal)
  controller.abort()
  resolve("late")
  await assert.rejects(task, { name: "AbortError" })
  await assert.rejects(bounded(Promise.resolve(), controller.signal), { name: "AbortError" })
  assert.equal(await bounded(Promise.resolve("ok"), new AbortController().signal), "ok")
})

test("each scene works without external assets and supports reduced motion", () => {
  const pages = ["offline", "unavailable", "missing", "forbidden", "broken", "slow"]
  const images = new Set()
  for (const kind of pages) {
    const html = artwork(kind, false)
    const src = html.match(/<img alt="" src="([^"]+)"/)[1]
    assert.ok(src.startsWith("data:image/svg+xml"))
    assert.match(decodeURIComponent(src), /<animateTransform/)
    assert.doesNotMatch(decodeURIComponent(artwork(kind, true)), /<animate/)
    assert.doesNotMatch(html, /<script|src="https?:/)
    images.add(src)
  }
  assert.equal(images.size, 6)
  assert.match(artwork("offline", false, true), /Try again/)
  assert.match(artwork("missing", false, true), /Back to home/)
})

test("offline worker caches only fallback assets and ignores API, uploads and writes", async () => {
  const handlers = {}
  let assets
  let fail = true
  const origin = "https://example.test"
  const source = await readFile(new URL("../public/recovery-sw.js", import.meta.url), "utf8")
  vm.runInNewContext(source, {
    URL,
    self: {
      location: { origin },
      addEventListener: (name, fn) => {
        handlers[name] = fn
      },
    },
    caches: {
      open: async () => ({
        addAll: (paths) => {
          assets = Array.from(paths)
        },
      }),
      match: async (key) => key,
    },
    fetch: async () => {
      if (fail) throw new TypeError()
      return "online"
    },
  })
  let ready
  handlers.install({
    waitUntil: (p) => {
      ready = p
    },
  })
  await ready
  assert.deepEqual(assets, ["/offline.html", "/reconnect.js"])
  const get = (path, method = "GET", mode = "navigate") => {
    let result
    handlers.fetch({
      request: { url: new URL(path, origin).href, method, mode },
      respondWith: (p) => {
        result = p
      },
    })
    return result
  }
  for (const path of ["/api/issues", "/uploads/123.png", "/__/auth/handler", "https://other.test/"])
    assert.equal(get(path), undefined)
  assert.equal(get("/report", "POST"), undefined)
  assert.equal(get("/file", "GET", "cors"), undefined)
  assert.equal(await get("/reviews"), "/offline.html")
  assert.equal(await get("/reconnect.js", "GET", "no-cors"), "/reconnect.js")
  fail = false
  assert.equal(await get("/reviews"), "online")
})
