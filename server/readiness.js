import Admin from "./models/Admin.js"
import { AuthState } from "./authState.js"
import GoogleAdmin from "./models/GoogleAdmin.js"
import Issue from "./models/Issue.js"
import Review from "./models/Review.js"

export const collections = [Admin, AuthState, GoogleAdmin, Issue, Review]

// Count legacy records without selecting any password, username or password hash.
export async function legacyCount(db) {
  return db.collection(Admin.collection.name).countDocuments({
    $or: [
      { password: { $exists: true } },
      { role: "superadmin", passwordHash: { $not: /^[a-f0-9]{32}:[a-f0-9]{128}$/ } },
    ],
  }, { maxTimeMS: 5000 })
}

export function readyKeys(value) {
  try {
    const settings = JSON.parse(value)
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) return false
    const keys = Object.values(settings)
    return keys.length > 0 && new Set(keys).size === keys.length &&
      Object.keys(settings).every(name => name.trim() && name === name.trim() && name.length <= 128) &&
      keys.every(key => typeof key === "string" && /^[A-Z2-7]{32}$/.test(key))
  } catch {
    return false
  }
}
