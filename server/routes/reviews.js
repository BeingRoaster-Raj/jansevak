import { audit } from "../audit.js"
import { ownerOrAdmin, fields, protectedRoutes } from "../access.js"
import { accountBudget } from "../authState.js"
import { publicList } from "../cache.js"
import Review from "../models/Review.js"
import { pageOptions, readPage } from "../pagination.js"

function logModeration(req, res, next) {
  if (!req.admin) return next()
  return audit("review." + req.method)(req, res, next)
}

function present(item, req) {
  const { _id, name, review, rating, createdAt, updatedAt } = item
  const canManage = Boolean(req.userId && (req.admin || req.userId === item.userId))
  return { _id, name, review, rating, createdAt, updatedAt, canManage }
}

function reviewScope(req) {
  return ownerOrAdmin(req, { _id: req.params.id })
}

export default protectedRoutes(route => {
  route("get", "/", "reviews", async (req, res) => {
    const options = pageOptions(req.query) ?? { page: 1, limit: 6 }
    const rating = Number(req.query.rating ?? 0)
    if (!options || Array.isArray(req.query.rating) || !Number.isInteger(rating) || rating < 0 || rating > 5) {
      return res.status(400).json({ message: "Invalid pagination or rating." })
    }
    async function load() {
      const page = await readPage(Review, {}, options, { rating })
      return { ...page, items: page.items.map(item => present(item, req)) }
    }
    // Personal ownership flags must never enter shared Redis responses.
    const page = req.userId ? await load() : await publicList(req, "reviews", options, load, rating)
    res.json(page)
  })

  route("post", "/", "account", accountBudget("review-create", 10), fields("name", "review", "rating"), async (req, res) => {
    const { name, review, rating } = req.body ?? {}
    if (typeof name !== "string" || !name.trim() || typeof review !== "string" || !review.trim() ||
        !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: "Invalid review." })
    }
    const saved = await Review.create({ name, review, rating, userId: req.userId })
    await req.app.locals.listCache?.invalidate("reviews")
    res.json(present(saved, req))
  })

  route("put", "/:id", "account", logModeration, accountBudget("review-change", 60), fields("review"), async (req, res) => {
    const review = req.body?.review
    if (typeof review !== "string" || !review.trim()) return res.status(400).json({ message: "Invalid review." })
    const updated = await Review.findOneAndUpdate(reviewScope(req), { $set: { review } },
      { runValidators: true, returnDocument: "after" })
    if (!updated) return res.status(404).json({ message: "Review not found." })
    await req.app.locals.listCache?.invalidate("reviews")
    res.json(present(updated, req))
  })

  route("delete", "/:id", "account", logModeration, accountBudget("review-change", 60), fields(), async (req, res) => {
    const removed = await Review.findOneAndDelete(reviewScope(req))
    if (!removed) return res.status(404).json({ message: "Review not found." })
    await req.app.locals.listCache?.invalidate("reviews")
    res.json({ message: "Review deleted successfully" })
  })
})
