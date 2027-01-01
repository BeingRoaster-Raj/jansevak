import { readFile, writeFile } from "node:fs/promises"
import { artwork } from "../src/recovery/view.js"

// Vercel serves 404.html with a real 404 for paths outside the SPA rewrites.
// Both fallback documents are independent of the React bundle and all credentials.
const css = await readFile("src/recovery/recovery.css", "utf8")
for (const kind of ["offline", "missing"]) {
  const offline = kind === "offline"
  const body = artwork(kind, false, true)
  const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#a8e8de">
    <title>JanSevak | ${offline ? "Offline" : "Page not found"}</title>
    <style>html {background:#a8e8de} body {margin:0} ${css} .jsv-failure picture {width:100%}</style></head>
    <body data-page="${kind}"><main class="jsv-failure">${body}</main><script src="/reconnect.js"></script></body></html>`
  await writeFile(offline ? "dist/offline.html" : "dist/404.html", doc)
}
