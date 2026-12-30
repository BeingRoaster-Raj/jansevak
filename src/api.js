import { auth } from "./Firebase"

export const api = (import.meta.env.VITE_API_ENDPOINT || "https://jansevak-2.onrender.com/api").replace(/\/$/, "")


export async function accountHeaders() {
  const token = await auth.currentUser?.getIdToken()
  if (!token) throw new Error("Please sign in again.")
  return { Authorization: "Bearer " + token }
}

export async function request(path, method = "GET", body, signal, superToken) {
  const headers = await accountHeaders()
  if (superToken) headers["X-Super-Admin"] = superToken
  if (body) headers["Content-Type"] = "application/json"
  const response = await fetch(api + path, {
    method, headers, body: JSON.stringify(body), signal: signal || AbortSignal.timeout(30000),
  })
  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(data?.message || "The service could not complete this request.")
    error.status = response.status
    throw error
  }
  return data
}
