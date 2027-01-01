import { showFailure } from "./recovery/view"
import styles from "./recovery/recovery.css?inline"

// The first paint stays independent of the app's stylesheet and React.
const style = document.createElement("style")
style.textContent = styles
document.head.append(style)

let close
const slow = setTimeout(() => {
  close = showFailure("slow")
}, 8000)
import("./main.jsx").then(
  () => {
    clearTimeout(slow)
    close?.()
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/recovery-sw.js").catch(() => {
        // The app still works without offline navigation in restricted browsers.
      })
    }
  },
  () => {
    clearTimeout(slow)
    close?.()
    showFailure(navigator.onLine ? "broken" : "offline")
    window.addEventListener("online", () => window.location.reload(), { once: true })
  },
)
