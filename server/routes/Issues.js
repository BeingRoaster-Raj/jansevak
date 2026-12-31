import { accountBudget, reserveReport } from "../authState.js"
import { publicList } from "../cache.js"
import { fields, protectedRoutes } from "../access.js"
import { limitReports, receivePhoto, savePhoto, removePhoto, StorageFull, InvalidPhoto } from "../reportImages.js"
import Issue, { statuses } from "../models/Issue.js"
import { pageOptions, readPage } from "../pagination.js"

// This representation can be cached across accounts. Keep details in /mine and admin responses.
function sharedIssue({ _id, title, category, status, statusChangedAt, createdAt }) {
  return { _id, title, category, status, statusChangedAt, createdAt }
}

function adminIssue({
  _id,
  title,
  description,
  location,
  category,
  status,
  statusChangedAt,
  imageUrl,
  photoTag,
  createdAt,
}) {
  return { _id, title, description, location, category, status, statusChangedAt, imageUrl, photoTag, createdAt }
}

// Device coordinates are optional and user supplied. They cannot verify presence.
function validTag(value) {
  if (!/^-?\d{1,2}\.\d{4},-?\d{1,3}\.\d{4}$/.test(value)) return false
  const [lat, lon] = value.split(",").map(Number)
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180
}

export default protectedRoutes((route) => {
  route("post", "/", "account", limitReports, accountBudget("report", 10), receivePhoto, fields("title", "description", "category", "location", "photoTag"), async (req, res) => {
    const { title, description, category, location, photoTag } = req.body ?? {}
    if (photoTag !== undefined && (!req.file || !validTag(photoTag))) {
      return res.status(400).json({ message: "Attach a photo and a valid location tag." })
    }
    if (![title, description, location].every((value) => typeof value === "string" && value.trim())) {
      return res.status(400).json({ message: "Missing required fields" })
    }

    const directory = req.app.locals.uploadDir ?? "uploads"
    let imageUrl = null
    let savedIssue
    try {
      if (req.file) imageUrl = await savePhoto(directory, req.file)
      if (!await reserveReport(req)) {
        await removePhoto(directory, imageUrl)
        return res.status(409).json({ message: "This report was just submitted. Check My Issues before retrying." })
      }
      savedIssue = await new Issue({
        title,
        description,
        category,
        location,
        userId: req.userId,
        imageUrl,
        photoTag,
      }).save()
    } catch (error) {
      await removePhoto(directory, imageUrl)
      if (error instanceof StorageFull || error.code === "ENOSPC") {
        return res.status(507).json({ message: "Photo storage is full. Please submit without a photo." })
      }
      if (error instanceof InvalidPhoto) {
        return res
          .status(415)
          .json({ message: "Choose a valid JPEG, PNG or WebP photo up to 40 megapixels." })
      }
      if (error.name === "ValidationError")
        return res.status(400).json({ message: "Invalid report details." })
      console.error("Report save failed.")
      return res.status(500).json({ message: "Could not save report." })
    }

    await req.app.locals.listCache?.invalidate("issues")
    res.json(savedIssue)
  })

  route("get", "/", "account", async (req, res) => {
    const options = pageOptions(req.query) ?? { page: 1, limit: 6 }
    if (!options) return res.status(400).json({ message: "Invalid pagination" })
    const issues = await publicList(req, "issues", options, async () => {
      const page = await readPage(Issue, {}, options)
      return { ...page, items: page.items.map(sharedIssue) }
    })
    // Repeat the projection on cache hits, including entries from older releases.
    res.json({ ...issues, items: issues.items.map(sharedIssue) })
  })

  route("get", "/mine", "account", async (req, res) => {
    res.set("Cache-Control", "private, no-store")
    const options = pageOptions(req.query)
    if (options === false) return res.status(400).json({ message: "Invalid pagination" })
    if (options) {
      return res.json(await readPage(Issue, { userId: req.userId }, options, { mine: true }))
    }
    const issues = await Issue.find({ userId: req.userId })
      .select("+statusUnread").limit(50)
      .sort({ updatedAt: -1, createdAt: -1 })
    res.json(issues)
  })

  route("patch", "/:id/status", "admin", fields("status"), async (req, res) => {
    const { status } = req.body || {}
    if (!statuses.includes(status)) {
      return res.status(400).json({ message: "Invalid issue or status." })
    }
    const changed = await Issue.findOneAndUpdate(
      { _id: req.params.id, status: { $ne: status } },
      { $set: { status, statusChangedAt: new Date(), statusUnread: true } },
      { returnDocument: "after", runValidators: true },
    )
    const issue = changed || (await Issue.findById(req.params.id))
    if (!issue) return res.status(404).json({ message: "Issue no longer exists." })
    if (changed) await req.app.locals.listCache?.invalidate("issues")
    res.json(adminIssue(issue))
  })

  route("patch", "/:id/read", "account", fields("statusChangedAt"), async (req, res) => {
    const timestamp = new Date(req.body?.statusChangedAt)
    if (typeof req.body?.statusChangedAt !== "string" || !Number.isFinite(timestamp.getTime())) {
      return res.status(400).json({ message: "Invalid update." })
    }
    // A newer status must stay unread even if a previous update was open.
    const result = await Issue.updateOne(
      { _id: req.params.id, userId: req.userId, statusChangedAt: timestamp },
      { $set: { statusUnread: false } },
      { timestamps: false },
    )
    if (!result.matchedCount) return res.status(409).json({ message: "Please refresh your issues." })
    res.sendStatus(204)
  })

  route("get", "/count/:userId", "account", async (req, res) => {
    if (req.params.userId !== req.userId) return res.sendStatus(403)
    res.json({ contributions: await Issue.countDocuments({ userId: req.userId }) })
  })

  route("delete", "/:id", "admin", fields(), async (req, res) => {
    const removed = await Issue.findByIdAndDelete(req.params.id)
    if (!removed) return res.status(404).json({ message: "Issue no longer exists." })
    await req.app.locals.listCache?.invalidate("issues")
    if (removed.imageUrl && !await Issue.exists({ imageUrl: removed.imageUrl })) {
      await removePhoto(req.app.locals.uploadDir ?? "uploads", removed.imageUrl)
    }
    res.sendStatus(204)
  })
})
