export function clientEndpoint(env, build = false) {
  // Vercel injects build metadata. Vite's automatic exports stay disabled.
  if (Object.keys(env).some(name => name !== "VITE_API_ENDPOINT" && !name.startsWith("VITE_VERCEL_"))) {
    throw new Error("Only VITE_API_ENDPOINT may be configured for this frontend.")
  }
  const value = env.VITE_API_ENDPOINT || "https://jansevak-2.onrender.com/api"
  if (value === "/api" || value === "/api/") return "/api"
  let url
  try { url = new URL(value) } catch { /* Avoid including invalid input in logs. */ }
  const local = url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  if ((build && local) || !url || url.username || url.password || url.search || url.hash ||
      !/^\/api\/?$/.test(url.pathname) ||
      !(url.protocol === "https:" || (local && url.protocol === "http:"))) {
    throw new Error("Use an HTTPS API URL ending in /api without embedded credentials, query or fragment.")
  }
  return url.origin + "/api"
}
