import cors from "cors"
import { rateLimit } from "express-rate-limit"
import { isIP } from "node:net"
import { URL } from "node:url"

function rejectConfig() {
  throw new Error("Invalid production security settings. Review PRODUCTION.md.")
}

function provisioned(env) {
  return env.FIREBASE_CHECK_REVOKED === "true" || Boolean(env.GOOGLE_APPLICATION_CREDENTIALS)
}

export function productionSettings(env, args = []) {
  if (env.NODE_ENV !== "production") {
    if (env.NODE_ENV && !["development", "test"].includes(env.NODE_ENV)) rejectConfig()
    return { production: false }
  }
  if (!provisioned(env) || env.LOCAL_API || env.DEBUG || env.NODE_DEBUG || env.FIREBASE_AUTH_EMULATOR_HOST ||
      args.some(arg => /^--(inspect(?:-brk|-wait)?|insecure-http-parser)(?:=|$)/.test(arg)) ||
      env.NODE_TLS_REJECT_UNAUTHORIZED === "0" || /--inspect|--insecure-http-parser/.test(env.NODE_OPTIONS || "")) rejectConfig()
  const origins = (env.FRONTEND_ORIGINS || "").split(",").map(value => value.trim())
  for (const origin of origins) {
    let url
    try { url = new URL(origin) } catch { rejectConfig() }
    if (url.protocol !== "https:" || url.origin !== origin) rejectConfig()
  }
  const proxies = (env.TRUSTED_PROXY_CIDRS || "").split(",").map(value => value.trim()).filter(Boolean)
  for (const proxy of proxies) {
    const [ip, bits, extra] = proxy.split("/")
    if (!isIP(ip) || extra !== undefined ||
        (bits !== undefined && (!/^[1-9][0-9]*$/.test(bits) || Number(bits) > (isIP(ip) === 4 ? 32 : 128)))) rejectConfig()
  }
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(env.MONGO_DB || "") || /^(admin|config|local)$/i.test(env.MONGO_DB)) rejectConfig()
  const mongo = env.MONGO_URI || ""
  if (!(/^mongodb\+srv:\/\//i.test(mongo) ||
      (/^mongodb:\/\//i.test(mongo) && /[?&](tls|ssl)=true(&|$)/i.test(mongo)))) rejectConfig()
  if (/[?&](?:tls|ssl)=false|[?&](?:tlsInsecure|tlsAllowInvalidCertificates|tlsAllowInvalidHostnames)=true/i.test(mongo)) rejectConfig()
  if (env.REDIS_URL && !env.REDIS_URL.startsWith("rediss://")) rejectConfig()
  // This free Render web service receives public traffic only via its TLS edge.
  // Explicit proxy ranges take precedence. Never trust the entire forwarded chain.
  const renderEdge = env.RENDER === "true" && env.RENDER_SERVICE_TYPE === "web" &&
    env.RENDER_EXTERNAL_HOSTNAME === "jansevak-2.onrender.com"
  return { production: true, origins, proxies, renderEdge }
}

export function secureApi(app, { production, origins = [], proxies = [], renderEdge = false }) {
  app.disable("x-powered-by")
  app.disable("etag")
  if (production) {
    app.set("env", "production")
    app.set("trust proxy", proxies.length ? proxies : renderEdge ? 1 : false)
  }
  const allow = origin => origins.includes(origin) ||
    (!production && /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin))
  app.use((req, res, next) => {
    res.set({
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
      "Cross-Origin-Resource-Policy": "same-origin",
    })
    if (production && !req.secure) return res.status(403).json({ message: "HTTPS required." })
    if (production) res.set("Strict-Transport-Security", "max-age=31536000")
    const origin = req.get("Origin")
    if (origin !== undefined && !allow(origin)) return res.sendStatus(403)
    if (!["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"].includes(req.method)) return res.sendStatus(405)
    next()
  })
  app.use(cors({
    origin: (origin, done) => done(null, Boolean(origin && allow(origin))),
    allowedHeaders: ["Authorization", "Content-Type", "X-Super-Admin"],
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
    maxAge: 600,
  }))
  // Cheap process-local ceiling before Firebase, body parsing and database reads.
  app.use(rateLimit({
    limit: 240, windowMs: 60000, standardHeaders: "draft-7", legacyHeaders: false,
    message: { message: "Too many requests. Try again shortly." },
  }))
}
