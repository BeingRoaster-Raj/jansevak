import mongoose from "mongoose"

export function gmailAddress(value) {
  if (typeof value !== "string") return null
  const email = value.trim().toLowerCase()
  return email.length <= 74 && /^[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com$/.test(email) ? email : null
}

// The normalized address is the unique key. No role or password is stored here.
const schema = new mongoose.Schema({ _id: { type: String, required: true } }, { timestamps: true, strict: "throw" })
export default mongoose.model("GoogleAdmin", schema)
