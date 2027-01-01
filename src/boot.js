// Keep app styles in the async chunk so they cannot block the inline loading scene.
import("./main.jsx").catch(() => {
  const status = document.querySelector("#session-loader p")
  const retry = document.createElement("a")
  retry.href = window.location.href
  retry.textContent = "Try again"
  status.replaceChildren("JanSevak couldn't load. ", retry)
})
