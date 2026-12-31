import express from "express"
import { secureApi } from "./security.js"
import reviewRoutes from "./routes/reviews.js"
import issueRoutes from "./routes/Issues.js"
import adminRoutes from "./routes/admins.js"
import { ownerOrAdmin, protectedRoutes } from "./access.js"
import Issue from "./models/Issue.js"
import { reportImages } from "./reportImages.js"

export function createApp(uploadDir = "uploads", settings = { production: false }) {
  const app = express()
  secureApi(app, settings)
  app.locals.uploadDir = uploadDir
  app.use(express.json({ limit: "32kb", inflate: false }))
  app.get("/", (req, res) => res.send("JanSevak API is running!"))
  app.use("/api/admin", adminRoutes)
  app.use("/api/reviews", reviewRoutes)
  app.use("/api/issues", issueRoutes)
  app.use(
    "/uploads",
    protectedRoutes((route) => {
      route(
        "get",
        "/:name",
        "account",
        async (req, res, next) => {
          const issue = await Issue.findOne(ownerOrAdmin(req, { imageUrl: "/uploads" + req.path }))
            .select("_id +photoData")
          if (!issue) return res.sendStatus(404)
          res.locals.photoData = issue.photoData
          next()
        },
        reportImages(uploadDir),
      )
    }),
  )
  app.use((req, res) => res.sendStatus(404))
  // Express recognizes error middleware by its four parameters.
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (res.headersSent) return res.destroy()
    if (error.type === "entity.too.large") return res.status(413).json({ message: "Request too large." })
    if (error.status === 415) return res.status(415).json({ message: "Unsupported request encoding." })
    if (error.code === 50) return res.status(503).json({ message: "Request timed out. Try again later." })
    if (error.code === 11000) return res.status(409).json({ message: "Record already exists." })
    if (error.status === 400 || error.name === "CastError" || error.name === "ValidationError") {
      return res.status(400).json({ message: "Invalid request." })
    }
    res.status(503).json({ message: "Service temporarily unavailable." })
  })
  return app
}
