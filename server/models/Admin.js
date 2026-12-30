import mongoose from "mongoose"

const adminSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  passwordHash: { type: String, select: false },
  tokenHash: { type: String, select: false },
  lastOtpStep: { type: Number, select: false },
  expires: { type: Date, select: false },
  role: { type: String, enum: ["superadmin", "admin"], default: "admin", immutable: true }
})

adminSchema.index({ tokenHash: 1 }, { sparse: true })
export default mongoose.model("Admin", adminSchema)
