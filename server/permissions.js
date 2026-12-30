import Admin from "./models/Admin.js"
import Issue from "./models/Issue.js"
import Review from "./models/Review.js"
import GoogleAdmin from "./models/GoogleAdmin.js"
import { AuthState } from "./authState.js"

export const runtimePermissions = new Map([
  [Admin.collection.name, ["find", "update"]],
  [GoogleAdmin.collection.name, ["find", "insert", "remove"]],
  [Issue.collection.name, ["find", "insert", "update", "remove"]],
  [Review.collection.name, ["find", "insert", "update", "remove"]],
  [AuthState.collection.name, ["find", "insert", "update"]],
])

export function hasRuntimePermissions(db, privileges) {
  if (!Array.isArray(privileges)) return false
  const needed = new Set()
  for (const [collection, actions] of runtimePermissions) {
    for (const action of actions) needed.add(collection + "/" + action)
  }
  for (const { resource, actions } of privileges) {
    const allowed = runtimePermissions.get(resource?.collection)
    if (!allowed || resource.db !== db || resource.cluster || resource.anyResource) return false
    for (const action of actions) {
      if (!allowed.includes(action)) return false
      needed.delete(resource.collection + "/" + action)
    }
  }
  return needed.size === 0
}

export async function checkPermissions(db) {
  const { authInfo } = await db.command({ connectionStatus: 1, showPrivileges: true })
  return hasRuntimePermissions(db.databaseName, authInfo?.authenticatedUserPrivileges)
}
