import { Buffer } from "node:buffer"
import { randomUUID } from "node:crypto"
import { statfs, lstat, mkdir, open, readFile, rename, unlink } from "node:fs/promises"
import path from "node:path"
import { rateLimit } from "express-rate-limit"
import multer from "multer"
import sharp from "sharp"
import Issue from "./models/Issue.js"

const maxBytes = 5 * 1024 * 1024
const extensions = new Map([
  [".jpg", "jpeg"], [".jpeg", "jpeg"], [".png", "png"], [".webp", "webp"],
])
const webpName = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/
const legacyName = /^\d{1,16}\.(?:png|jpe?g|webp)$/i
const formatOf = name => extensions.get(path.extname(name).toLowerCase())

export class InvalidPhoto extends Error {}

export const limitReports = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: req => req.userId,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many report attempts. Please try again in 15 minutes." },
})

const parsePhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes, files: 1, fields: 6, parts: 8, fieldSize: 16384, fieldNameSize: 64 },
  fileFilter(req, file, done) {
    const format = formatOf(file.originalname)
    if (!format || file.mimetype !== "image/" + format) return done(new InvalidPhoto())
    done(null, true)
  },
}).single("photo")

// Bound memory used by concurrent multipart requests, including image decoding.
let activeUploads = 0
export function receivePhoto(req, res, next) {
  if (!req.is("multipart/form-data")) return next()
  if (activeUploads >= 4) return res.status(503).json({ message: "Photo uploads are busy. Try again shortly." })
  activeUploads++
  res.once("close", () => { activeUploads-- })
  parsePhoto(req, res, error => {
    if (!error) return next()
    if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ message: "Photos must be under 5 MB." })
    if (error instanceof InvalidPhoto) return res.status(415).json({ message: "Choose a JPEG, PNG or WebP photo." })
    res.status(400).json({ message: "Invalid report. Attach only one photo." })
  })
}

function signature(bytes) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpeg"
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "png"
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "webp"
}

async function encode(bytes, expected) {
  if (!expected || signature(bytes) !== expected) throw new InvalidPhoto()
  try {
    const image = sharp(bytes, { limitInputPixels: 40000000, failOn: "warning" })
    const info = await image.metadata()
    if (info.format !== expected || info.pages > 1) throw new InvalidPhoto()
    // Decode and rewrite even WebP input. Never preserve embedded metadata.
    for (const [size, quality] of [[1600, 80], [1200, 73], [800, 65], [512, 60]]) {
      const output = await image.clone().autoOrient()
        .resize(size, size, { fit: "inside", withoutEnlargement: true })
        .webp({ quality }).toBuffer()
      if (output.length <= 256 * 1024) return output
    }
    throw new InvalidPhoto()
  } catch {
    throw new InvalidPhoto()
  }
}

async function discard(file) {
  try {
    await unlink(file)
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not clean up report photo.")
  }
}

export class StorageFull extends Error {}

export function checkCapacity({ bavail, bsize }, bytes) {
  // Keep at least 256 MiB free on the private upload volume.
  if (bavail * bsize < bytes + 256 * 1024 * 1024) throw new StorageFull()
}

async function writePhoto(directory, bytes) {
  await mkdir(directory, { recursive: true, mode: 0o700 })
  checkCapacity(await statfs(directory), bytes.length)
  const name = randomUUID() + ".webp"
  const file = path.join(directory, name)
  const handle = await open(file, "wx", 0o600)
  try {
    try {
      await handle.writeFile(bytes)
    } finally {
      await handle.close()
    }
    return name
  } catch (error) {
    await discard(file)
    throw error
  }
}

export async function preparePhoto(file) {
  const photoData = await encode(file.buffer, formatOf(file.originalname))
  // Soft budget. Concurrent uploads may overlap, so leave substantial headroom.
  const [usage] = await Issue.aggregate([
    { $group: { _id: null, bytes: { $sum: "$photoSize" } } },
  ])
  if ((usage?.bytes ?? 0) + photoData.length > 300 * 1024 ** 2) throw new StorageFull()
  return { imageUrl: "/uploads/" + randomUUID() + ".webp", photoData, photoSize: photoData.length }
}

export async function removePhoto(directory, url) {
  if (!url?.startsWith("/uploads/")) return
  const name = url.slice("/uploads/".length)
  if (webpName.test(name)) return discard(path.join(directory, name))
  if (!legacyName.test(name)) return
  // A legacy name can be shared. The route checks remaining references first.
  const source = path.join(directory, name)
  try {
    const { mtimeMs } = await checkFile(source)
    await discard(path.join(directory, ".webp-cache", "validated", name + "." + mtimeMs + ".webp"))
    await discard(source)
  } catch (error) {
    if (error.code !== "ENOENT") console.warn("Legacy photo requires manual cleanup.")
  }
}

async function checkFile(file) {
  const info = await lstat(file)
  if (!info.isFile() || info.size > maxBytes) throw new InvalidPhoto()
  return info
}

// Old numeric URLs are retained, but only our own re-encoded copies are served.
export function reportImages(directory) {
  const root = path.resolve(directory)
  const cache = path.join(root, ".webp-cache", "validated")
  const pending = new Map()

  async function legacyPhoto(name) {
    const source = path.join(root, name)
    const { mtimeMs } = await checkFile(source)
    const output = path.join(cache, name + "." + mtimeMs + ".webp")
    try {
      await checkFile(output)
    } catch (error) {
      if (error.code !== "ENOENT") throw error
      const bytes = await encode(await readFile(source), formatOf(name))
      const temp = path.join(cache, await writePhoto(cache, bytes))
      try {
        await rename(temp, output)
      } finally {
        await discard(temp)
      }
    }
    return output
  }

  return async (req, res) => {
    if (!["GET", "HEAD"].includes(req.method)) return res.sendStatus(405)
    const name = req.path.slice(1)
    try {
      let file
      const bytes = res.locals.photoData
      if (bytes) {
        if (signature(bytes) !== "webp") return res.sendStatus(404)
      } else if (webpName.test(name)) {
        file = path.join(root, name)
        await checkFile(file)
      } else if (legacyName.test(name)) {
        if (!pending.has(name)) {
          if (pending.size >= 4) return res.sendStatus(503)
          pending.set(name, legacyPhoto(name).finally(() => pending.delete(name)))
        }
        file = await pending.get(name)
      } else {
        return res.sendStatus(404)
      }
      res.set({
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      })
      if (bytes) return res.send(Buffer.from(bytes))
      res.sendFile(file, { dotfiles: "allow" }, error => {
        if (error && !res.headersSent) res.status(404).end()
      })
    } catch {
      res.sendStatus(404)
    }
  }
}
