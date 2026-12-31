import { adminList } from "../pagination.js"
import GoogleAdmin, { gmailAddress } from "../models/GoogleAdmin.js"
import { limitUnlock, endSession, accountBudget } from "../authState.js"
import { rateLimit } from "express-rate-limit"
import { fields, protectedRoutes } from "../access.js"
import Issue from "../models/Issue.js"
import Review from "../models/Review.js"
import Admin from "../models/Admin.js"
import { authenticate, profile } from "../auth.js"

const limitLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  message: { message: "Too many attempts. Try again in 15 minutes." },
})

export default protectedRoutes((route) => {
  route("get", "/session", "account", (req, res) => {
    const account = req.admin ? profile(req.admin) : { userId: req.userId, role: "user" }
    res.json({ ...account, privateReports: true })
  })

  route("post", "/signout", "account", fields(), endSession)

  route("get", "/issues", "admin", accountBudget("admin-list", 240), adminList(Issue, ["title", "description", "location", "category", "status"]))
  route("get", "/reviews", "admin", accountBudget("admin-list", 240), adminList(Review, ["name", "review"]))

  route("post", "/login", "admin", limitLogin, limitUnlock, fields("username", "password", "code"), async (req, res) => {
    const { username, password, code } = req.body || {}
    if (typeof username !== "string" || !username.trim() || typeof password !== "string" || !password || password.length > 1024 || username.length > 128) {
      return res.status(400).json({ message: "Enter your username and password." })
    }
    if (typeof code !== "string" || !/^[0-9]{6}$/.test(code)) {
      return res.status(400).json({ message: "Enter the six-digit authenticator code." })
    }
    const result = await authenticate(username.trim(), password, req.adminBinding, code)
    if (!result) return res.status(401).json({ message: "Could not verify credentials. Check your details and use a fresh code." })
    res.json(result)
  })

  route("post", "/logout", "super", fields(), async (req, res) => {
    await Admin.updateOne({ role: "superadmin", tokenHash: req.tokenHash }, { $unset: { tokenHash: 1, expires: 1 } })
    res.sendStatus(204)
  })

  route("get", "/google", "super", accountBudget("admin-list", 240), adminList(GoogleAdmin, ["_id"], true))

  route("post", "/google", "super", accountBudget("grant-change", 30), fields("email"), async (req, res) => {
    const email = gmailAddress(req.body?.email)
    if (!email) return res.status(400).json({ message: "Enter a valid @gmail.com address." })
    await GoogleAdmin.create({ _id: email })
    res.status(201).json({ _id: email, username: email, role: "admin" })
  })

  route("delete", "/google/:email", "super", accountBudget("grant-change", 30), fields(), async (req, res) => {
    const email = gmailAddress(req.params.email)
    if (!email) return res.status(400).json({ message: "Invalid Gmail address." })
    if (email === req.admin.username) {
      return res.status(400).json({ message: "You cannot remove your current Google account." })
    }
    const result = await GoogleAdmin.deleteOne({ _id: email })
    if (!result.deletedCount) return res.status(404).json({ message: "Access already removed." })
    res.sendStatus(204)
  })
})
