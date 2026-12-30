import { useEffect, useRef, useState } from "react"
import { accountHeaders, api } from "../api"

export default function ReportPhoto({ path, alt }) {
  const frame = useRef(null)
  const [src, setSrc] = useState(null)

  useEffect(() => {
    // Never attach a bearer token to an arbitrary URL stored in a report.
    if (!/^\/uploads\/[a-f0-9-]+\.(webp|png|jpe?g)$/i.test(path)) return
    const url = new URL(path, new URL(api, window.location.origin))
    const controller = new AbortController()
    let objectUrl
    async function load() {
      try {
        const response = await fetch(url, {
          headers: await accountHeaders(), signal: controller.signal, redirect: "error", cache: "no-store",
        })
        if (!response.ok || response.headers.get("content-type") !== "image/webp") throw new Error()
        const photo = await response.blob()
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(photo)
        setSrc(objectUrl)
      } catch {
        if (!controller.signal.aborted) setSrc("")
      }
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        load()
      }
    }, { rootMargin: "300px" })
    observer.observe(frame.current)
    return () => {
      observer.disconnect()
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path])

  return (
    <div ref={frame} style={{ minHeight: src === "" ? 0 : 180 }}>
      {src && <img src={src} alt={alt} decoding="async" />}
      {src === "" && <p>Photo unavailable.</p>}
    </div>
  )
}
