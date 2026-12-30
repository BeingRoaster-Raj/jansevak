import GoogleAdmin, { gmailAddress } from "../models/GoogleAdmin.js"
import { rateLimit } from "express-rate-limit"
import express from "express"
import Admin from "../models/Admin.js"
import { authenticate, profile, requireAccount, requireSuperAdmin } from "../auth.js"

const router = express.Router()
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store")
  next()
})

const limitLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  message: { message: "Too many attempts. Try again in 15 minutes." },
})

router.use(requireAccount)
router.get("/session", (req, res) => {
  res.json(req.admin ? profile(req.admin) : { userId: req.userId, role: "user" })
})

router.use((req, res, next) => {
  if (!req.admin) return res.status(403).json({ message: "Google admin access required." })
  next()
})

router.post("/login", limitLogin, async (req, res) => {
  const { username, password } = req.body || {}
  if (typeof username !== "string" || !username.trim() || typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Enter your username and password." })
  }
  const result = await authenticate(username.trim(), password, req.userId)
  if (!result) return res.status(401).json({ message: "Incorrect username or password." })
  res.json(result)
})

router.use(requireSuperAdmin)
router.post("/logout", async (req, res) => {
  await Admin.updateOne({ tokenHash: req.tokenHash }, { $unset: { tokenHash: 1, expires: 1 } })
  res.sendStatus(204)
})

router.get("/google", async (req, res) => {
  const grants = await GoogleAdmin.find().select("_id").sort({ _id: 1 })
  res.json(grants.map(grant => ({ _id: grant._id, username: grant._id, role: "admin" })))
})

router.post("/google", async (req, res) => {
  const email = gmailAddress(req.body?.email)
  if (!email) return res.status(400).json({ message: "Enter a valid @gmail.com address." })
  await GoogleAdmin.create({ _id: email })
  res.status(201).json({ _id: email, username: email, role: "admin" })
})

router.delete("/google/:email", async (req, res) => {
  const email = gmailAddress(req.params.email)
  if (!email) return res.status(400).json({ message: "Invalid Gmail address." })
  if (email === req.admin.username) {
    return res.status(400).json({ message: "You cannot remove your current Google account." })
  }
  const result = await GoogleAdmin.deleteOne({ _id: email })
  if (!result.deletedCount) return res.status(404).json({ message: "Access already removed." })
  res.sendStatus(204)
})

router.use((error, req, res, next) => {
  if (error.code === 11000) return res.status(409).json({ message: "This Gmail address already has admin access." })
  res.status(503).json({ message: "Admin service unavailable. Try again later." })
})
export default router
