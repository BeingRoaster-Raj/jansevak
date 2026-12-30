import { publicList } from "../cache.js"
import { requireAdmin, requireAccount } from "../auth.js"
import express from "express"
import multer from "multer"
import path from "path"
import fs from "fs"
import Issue, { statuses } from "../models/Issue.js"
import { pageOptions, readPage } from "../pagination.js"

const router = express.Router()

// 📂 Ensure uploads folder exists
const uploadDir = "uploads"
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir)
  console.log("📂 Created uploads folder")
}

// 📸 Multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname))
  },
})
const upload = multer({ storage })

// ➕ POST: Create new issue
router.post("/", requireAccount, upload.single("photo"), async (req, res) => {
  try {
    const { title, description, category, location } = req.body
    const { userId } = req

    // ✅ Require login
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized. Please log in first." })
    }

    if (!title || !description || !location) {
      return res.status(400).json({ message: "Missing required fields" })
    }

    const newIssue = new Issue({
      title,
      description,
      category,
      location,
      userId, // ✅ now stored
      imageUrl: req.file ? `/uploads/${req.file.filename}` : null,
    })

    const savedIssue = await newIssue.save()

    await req.app.locals.listCache?.invalidate("issues")
    res.json(savedIssue)
  } catch (err) {
    console.error("❌ Error saving issue:", err)
    res.status(500).json({ message: "Server Error", error: err.message })
  }
})

// 📄 GET: All issues
router.get("/", async (req, res) => {
  try {
    const options = pageOptions(req.query)
    if (options === false) return res.status(400).json({ message: "Invalid pagination" })
    const issues = await publicList(req, "issues", options, () =>
      options ? readPage(Issue, {}, options) : Issue.find().sort({ createdAt: -1 })
    )
    res.json(issues)
  } catch (err) {
    console.error("❌ Error fetching issues:", err)
    res.status(500).json({ message: "Server Error", error: err.message })
  }
})

router.get("/mine", requireAccount, async (req, res) => {
  res.set("Cache-Control", "private, no-store")
  const options = pageOptions(req.query)
  if (options === false) return res.status(400).json({ message: "Invalid pagination" })
  if (options) {
    return res.json(await readPage(Issue, { userId: req.userId }, options, { mine: true }))
  }
  const issues = await Issue.find({ userId: req.userId })
    .select("+statusUnread").sort({ updatedAt: -1, createdAt: -1 })
  res.json(issues)
})

router.patch("/:id/status", requireAdmin, async (req, res) => {
  const { status } = req.body || {}
  if (!statuses.includes(status) || !/^[a-f0-9]{24}$/i.test(req.params.id)) {
    return res.status(400).json({ message: "Invalid issue or status." })
  }
  const changed = await Issue.findOneAndUpdate(
    { _id: req.params.id, status: { $ne: status } },
    { $set: { status, statusChangedAt: new Date(), statusUnread: true } },
    { new: true, runValidators: true }
  )
  const issue = changed || await Issue.findById(req.params.id)
  if (!issue) return res.status(404).json({ message: "Issue no longer exists." })
  if (changed) await req.app.locals.listCache?.invalidate("issues")
  res.json(issue)
})

router.patch("/:id/read", requireAccount, async (req, res) => {
  const timestamp = new Date(req.body?.statusChangedAt)
  if (!/^[a-f0-9]{24}$/i.test(req.params.id) || !Number.isFinite(timestamp.getTime())) {
    return res.status(400).json({ message: "Invalid update." })
  }
  // A newer status must stay unread even if a previous update was open.
  const result = await Issue.updateOne(
    { _id: req.params.id, userId: req.userId, statusChangedAt: timestamp },
    { $set: { statusUnread: false } }, { timestamps: false }
  )
  if (!result.matchedCount) return res.status(409).json({ message: "Please refresh your issues." })
  res.sendStatus(204)
})

router.get("/count/:userId", async (req, res) => {
  try {
    const contributions = await Issue.countDocuments({ userId: req.params.userId })
    res.json({ contributions })
  } catch {
    res.status(500).json({ message: "Could not count reports" })
  }
})

router.delete("/:id", requireAdmin, async (req, res) => {
  const removed = await Issue.findByIdAndDelete(req.params.id)
  if (!removed) return res.status(404).json({ message: "Issue no longer exists." })
  await req.app.locals.listCache?.invalidate("issues")
  res.sendStatus(204)
})

export default router
