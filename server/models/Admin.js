import mongoose from "mongoose"

const adminSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, select: false }, // Legacy accounts upgrade on login.
  passwordHash: { type: String, select: false },
  tokenHash: { type: String, select: false },
  expires: { type: Date, select: false },
  role: { type: String, enum: ["superadmin", "admin"], default: "admin" }
})

export default mongoose.model("Admin", adminSchema)
