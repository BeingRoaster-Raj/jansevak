import express from "express"
import { audit } from "./audit.js"
import { requireAccount, requireAdmin, requireSuperAdmin } from "./auth.js"

// Only the reviews feed supports anonymous and authenticated representations.
function reviewViewer(req, res, next) {
  if (req.get("Authorization") === undefined) return next()
  return requireAccount(req, res, next)
}

const policies = new Map([
  ["reviews", [reviewViewer]],
  ["account", [requireAccount]],
  ["admin", requireAdmin],
  ["super", [...requireAdmin, requireSuperAdmin]],
])

// Only for records that administrators may moderate. Personal counters and
// notification state must always use the authenticated UID, even for admins.
export function ownerOrAdmin(req, selector) {
  if (!req.userId) throw new Error("Missing authenticated account")
  return req.admin ? selector : { ...selector, userId: req.userId }
}

function validateId(req, res, next) {
  if (req.params.id !== undefined && !/^[a-f0-9]{24}$/i.test(req.params.id)) {
    return res.status(400).json({ message: "Invalid record ID." })
  }
  next()
}

const widths = new Map(Object.entries({
  title: 160, description: 4000, location: 500, category: 40, status: 40,
  name: 100, review: 2000, email: 254, username: 128, password: 1024,
  code: 6, statusChangedAt: 40, photoTag: 20,
}))

function validField(name, value) {
  if (name === "rating") return Number.isInteger(value) && value >= 1 && value <= 5
  return widths.has(name) && typeof value === "string" && value.length <= widths.get(name)
    && !value.includes("\u0000")
}

// Mutations must declare their writable scalar fields. Run after body parsing
// (including multipart), but before the handler performs any persistence.
const fieldChecks = new WeakSet()

export function fields(...names) {
  const allowed = new Set(names)
  function check(req, res, next) {
    const body = req.body
    if (body === undefined) {
      if (!allowed.size && !req.headers["transfer-encoding"] && !Number(req.headers["content-length"])) return next()
      return res.status(400).json({ message: "Invalid request body." })
    }
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some(key => !allowed.has(key) || !validField(key, body[key]))) {
      return res.status(400).json({ message: "Unexpected or invalid field." })
    }
    next()
  }
  fieldChecks.add(check)
  return check
}

// Keep the underlying router private to the registration function. An omitted
// policy is a startup error, never an implicitly public handler.
export function protectedRoutes(register) {
  const router = express.Router({ caseSensitive: true })
  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store")
    next()
  })
  register((method, path, policy, ...handlers) => {
    const guards = policies.get(policy)
    if (
      (policy === "reviews" && (method !== "get" || path !== "/")) ||
      !guards ||
      !["get", "post", "put", "patch", "delete"].includes(method) ||
      !handlers.length
    ) {
      throw new Error("Missing or invalid access policy for " + method + " " + path)
    }
    if (method !== "get" && (handlers.length < 2 || !fieldChecks.has(handlers.at(-2)))) {
      throw new Error("Missing writable field policy for " + method + " " + path)
    }
    const log = method !== "get" && ["admin", "super"].includes(policy)
      ? [audit(policy + "." + method + "." + path)] : []
    router[method](path, ...guards, validateId, ...log, ...handlers)
  })
  router.use((req, res) => res.sendStatus(404))
  return router
}
