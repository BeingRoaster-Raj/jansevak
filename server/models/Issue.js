import mongoose from "mongoose"

export const statuses = ["Initiated", "In the process", "Completed"]

const issueSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ["Garbage", "Road", "Water", "Street Lights", "Sewage", "Other"],
      default: "Other",
    },
    location: { type: String, required: true },
    imageUrl: { type: String },
    photoTag: { type: String, immutable: true, maxlength: 20 },
    status: { type: String, enum: statuses, default: statuses[0] },
    statusChangedAt: Date,
    statusUnread: { type: Boolean, default: false, select: false },
    userId: { type: String, required: true, immutable: true },
  },
  { timestamps: true }
)

issueSchema.index({ userId: 1, updatedAt: -1, _id: -1 })
issueSchema.index({ createdAt: -1, _id: -1 })
issueSchema.index({ imageUrl: 1, userId: 1 })
export default mongoose.model("Issue", issueSchema)
