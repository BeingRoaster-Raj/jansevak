import { publicList } from "../cache.js"
import { requireAccount } from "../auth.js"
import express from "express"
import Review from "../models/Review.js"
import { pageOptions, readPage } from "../pagination.js"

const router = express.Router()

// 📄 GET all reviews
router.get("/", async (req, res) => {
  try {
    const options = pageOptions(req.query)
    if (options === false) return res.status(400).json({ message: "Invalid pagination" })
    if (options) {
      const rating = Number(req.query.rating ?? 0)
      if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
        return res.status(400).json({ message: "Invalid rating" })
      }
      return res.json(await publicList(req, "reviews", options,
        () => readPage(Review, {}, options, { rating }), rating))
    }
    const reviews = await publicList(req, "reviews", options, () => Review.find().sort({ createdAt: -1 }))
    res.json(reviews)
  } catch (error) {
    res.status(500).json({ message: error.message })
  }
})

// ➕ POST new review (requires login)
router.post("/", requireAccount, async (req, res) => {
  try {
    const { name, review, rating } = req.body
    const { userId } = req

    if (!userId) {
      return res
        .status(401)
        .json({ message: "Unauthorized. Please log in first." })
    }

    const newReview = new Review({ name, review, rating, userId })
    await newReview.save()
    await req.app.locals.listCache?.invalidate("reviews")
    res.json(newReview)
  } catch (error) {
    res.status(400).json({ message: error.message })
  }
})

// ✏️ PUT update review (only by same user or admin)
router.put("/:id", requireAccount, async (req, res) => {
  try {
    const { id } = req.params
    const { userId } = req

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" })
    }

    const review = await Review.findById(id)
    if (!review) {
      return res.status(404).json({ message: "Review not found" })
    }

    // ✅ Allow if same user OR admin
    if (review.userId !== userId && !req.admin) {
      return res
        .status(403)
        .json({ message: "Forbidden. You cannot edit this review." })
    }

    const updatedReview = await Review.findByIdAndUpdate(id, { review: req.body.review }, {
      runValidators: true,
      new: true,
    })
    await req.app.locals.listCache?.invalidate("reviews")
    res.json(updatedReview)
  } catch (error) {
    res.status(400).json({ message: error.message })
  }
})

// ❌ DELETE review (only by same user or admin)
router.delete("/:id", requireAccount, async (req, res) => {
  try {
    const { id } = req.params
    const { userId } = req

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" })
    }

    const review = await Review.findById(id)
    if (!review) {
      return res.status(404).json({ message: "Review not found" })
    }

    // ✅ Allow if same user OR admin
    if (review.userId !== userId && !req.admin) {
      return res
        .status(403)
        .json({ message: "Forbidden. You cannot delete this review." })
    }

    await Review.findByIdAndDelete(id)
    await req.app.locals.listCache?.invalidate("reviews")
    res.json({ message: "Review deleted successfully" })
  } catch (error) {
    res.status(500).json({ message: error.message })
  }
})

export default router
