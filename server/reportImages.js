import { mkdir, stat, rename, unlink } from "node:fs/promises"
import path from "node:path"
import { randomUUID } from "node:crypto"
import sharp from "sharp"

async function convert(source, cache, output) {
  await mkdir(cache, { recursive: true })
  const temp = path.join(cache, randomUUID() + ".webp")
  try {
    await sharp(source, { limitInputPixels: 40000000 })
      .autoOrient()
      .webp({ quality: 84 })
      .toFile(temp)
    await rename(temp, output)
  } finally {
    await unlink(temp).catch(() => {})
  }
}

// Keep stored report URLs valid. Only generate a derivative when requested.
export function reportImages(directory) {
  const root = path.resolve(directory)
  const cache = path.join(root, ".webp-cache")
  const pending = new Map()

  return async (req, res, next) => {
    if (req.method !== "GET" || !/^\/\d+\.(?:png|jpe?g)$/i.test(req.path)) return next()
    res.vary("Accept")
    if (!req.get("Accept")?.includes("image/webp") || !req.accepts("image/webp")) return next()

    const name = req.path.slice(1)
    const source = path.join(root, name)
    try {
      const { mtimeMs } = await stat(source)
      const output = path.join(cache, name + "." + mtimeMs + ".webp")
      if (!(await stat(output).catch(() => null))) {
        if (!pending.has(output)) {
          pending.set(output, convert(source, cache, output).finally(() => pending.delete(output)))
        }
        await pending.get(output)
      }
      res.sendFile(output, { dotfiles: "allow" })
    } catch {
      // Unsupported input or read-only hosting: let express.static serve the original.
      next()
    }
  }
}
