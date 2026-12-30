import { publicList } from "../cache.js"
import { requireAdmin, requireAccount } from "../auth.js"
import express from "express"
import { limitReports, receivePhoto, savePhoto, removePhoto, InvalidPhoto } from "../reportImages.js"
import Issue, { statuses } from "../models/Issue.js"
import { pageOptions, readPage } from "../pagination.js"

const router = express.Router()

router.post("/", requireAccount, limitReports, receivePhoto, async (req, res) => {
  const { title, description, category, location } = req.body ?? {}
  if (![title, description, location].every(value => typeof value === "string" && value.trim())) {
    return res.status(400).json({ message: "Missing required fields" })
  }

  const directory = req.app.locals.uploadDir ?? "uploads"
  let imageUrl = null
  let savedIssue
  try {
    if (req.file) imageUrl = await savePhoto(directory, req.file)
    savedIssue = await new Issue({
      title, description, category, location, userId: req.userId, imageUrl,
    }).save()
  } catch (error) {
    await removePhoto(directory, imageUrl)
    if (error instanceof InvalidPhoto) {
      return res.status(415).json({ message: "Choose a valid JPEG, PNG or WebP photo up to 40 megapixels." })
    }
    if (error.name === "ValidationError") return res.status(400).json({ message: "Invalid report details." })
    console.error("Report save failed", error.name)
    return res.status(500).json({ message: "Could not save report." })
  }

  await req.app.locals.listCache?.invalidate("issues")
  res.json(savedIssue)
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
  await removePhoto(req.app.locals.uploadDir ?? "uploads", removed.imageUrl)
  await req.app.locals.listCache?.invalidate("issues")
  res.sendStatus(204)
})

export default router
