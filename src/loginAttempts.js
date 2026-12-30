// This only throttles the UI. Firebase enforces its own provider-side quotas.
const limits = { login: 5, signup: 3, reset: 3, factor: 5 }
const recent = new Map()

export function allowAttempt(action, now = Date.now()) {
  const history = (recent.get(action) ?? []).filter(time => now - time < 15 * 60000)
  if (history.length >= limits[action]) return false
  recent.set(action, [...history, now])
  return true
}

export function clearAttempts(action) {
  recent.delete(action)
}

export const recoveryNotice = "If an account exists, check your inbox for a reset link."
export function authNotice(action, code) {
  if (action === "reset" && ["auth/user-not-found", "auth/invalid-credential", "auth/user-disabled"].includes(code)) {
    return recoveryNotice
  }
  if (action === "signup" && code === "auth/email-already-in-use") {
    return "Could not create this account. Try signing in or resetting your password."
  }
  if (["auth/user-not-found", "auth/user-disabled", "auth/wrong-password", "auth/invalid-credential"].includes(code)) {
    return "Check your email and password."
  }
}
