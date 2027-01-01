import { bounded, httpError } from "./recovery/failure"
import { auth } from "./Firebase"

export const api = import.meta.env.VITE_API_ENDPOINT.replace(/\/$/, "")


export async function accountHeaders() {
  const token = await auth.currentUser?.getIdToken()
  if (!token) throw new Error("Please sign in again.")
  return { Authorization: "Bearer " + token }
}

export async function request(path, method = "GET", body, signal, superToken) {
  const deadline = AbortSignal.timeout(30000)
  signal = signal ? AbortSignal.any([signal, deadline]) : deadline
  const headers = await bounded(accountHeaders(), signal)
  signal.throwIfAborted()
  if (superToken) headers["X-Super-Admin"] = superToken
  if (body) headers["Content-Type"] = "application/json"
  const response = await fetch(api + path, {
    method, headers, redirect: "error", cache: "no-store", body: JSON.stringify(body), signal,
  })
  if (!response.ok) {
    const error = httpError(response)
    if (response.status < 500) {
      const data = await response.json().catch(() => null)
      if (typeof data?.message === "string") error.message = data.message
    }
    throw error
  }
  return response.status === 204 ? null : response.json()
}
