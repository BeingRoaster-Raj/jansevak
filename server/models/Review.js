import mongoose from "mongoose"

const reviewSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    review: { type: String, required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    userId: { type: String, required: true, immutable: true },
  },
  { timestamps: true }
)

reviewSchema.index({ createdAt: -1, _id: -1 })
export default mongoose.model("Review", reviewSchema)
