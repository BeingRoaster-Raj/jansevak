import { sceneSource } from "./art.js"

const pages = {
  offline: [
    "Offline",
    "You’re offline",
    "Check your Wi-Fi or mobile data. We’ll try again when you reconnect.",
  ],
  unavailable: [
    "Service unavailable",
    "We’ll be back soon",
    "JanSevak can’t reach the service right now. Please try again in a few moments.",
  ],
  missing: [
    "404 · Page not found",
    "This road ends here",
    "The page you’re looking for may have moved. Check the address or head back home.",
  ],
  forbidden: [
    "403 · Access denied",
    "This area is restricted",
    "Your account doesn’t have access to this page. Try a different account or return home.",
  ],
  broken: [
    "Application error",
    "Something went wrong",
    "We couldn’t load this page. Please try again or return to the homepage.",
  ],
  slow: [
    "Network delay",
    "Still connecting…",
    "This is taking longer than usual. You can keep waiting or try again.",
  ],
}

// The offline build and the app share only constant artwork and copy. Never insert response text.
export function artwork(kind, reduced, standalone = false) {
  const [label, title, message] = pages[kind]
  const actions = !standalone
    ? ""
    : kind === "offline"
      ? '<a href="">Try again</a>'
      : '<a href="/">Back to home</a><button>Go back</button>'
  const image = `<img alt="" src="${sceneSource(kind, reduced)}">`
  const scene = standalone
    ? `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${sceneSource(kind, true)}">${image}</picture>`
    : image
  return `<section>
    <div class="copy">
      <div class="brand"><svg viewBox="0 0 40 50" aria-hidden="true"><path d="M20 49Q1 28 1 19a19 19 0 1 1 38 0Q39 28 20 49" fill="#087568"/><circle cx="20" cy="19" r="9" fill="#abf4d5"/></svg>Jan<b>Sevak</b></div>
      <small>${label}</small><h1>${title}</h1><p>${message}</p>
      <div class="actions">${actions}</div>
    </div>
    ${scene}
  </section>`
}

// A modal keeps the underlying page mounted (including unsent files) but inert.
export function showFailure(kind, options = {}) {
  const dialog = document.createElement("dialog")
  dialog.className = "jsv-failure"
  dialog.setAttribute("aria-label", pages[kind][1])
  dialog.innerHTML = artwork(kind, window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  const actions = dialog.querySelector(".actions")
  if (options.message) dialog.querySelector("p").textContent = options.message
  function button(label, action) {
    const element = document.createElement("button")
    element.textContent = label
    element.onclick = action
    actions.append(element)
  }
  function close() {
    dialog.close()
    dialog.remove()
  }
  const retry = options.retry ?? (() => window.location.reload())
  const home = options.home ?? (() => window.location.assign("/"))
  if (options.retryLabel) button(options.retryLabel, retry)
  else if (kind === "slow") {
    button("Keep waiting", close)
    button("Try again", () => {
      close()
      retry()
    })
  } else if (kind === "offline" && options.retry) {
    button("Try again", () => {
      if (navigator.onLine) retry()
      else
        dialog.querySelector("p").textContent =
          "Still offline. Check your connection. We’ll reconnect automatically."
    })
  } else if (kind === "missing") {
    button("Back to home", home)
    if (options.back) button("Go back", options.back)
    else if (options.dismiss) button("Return to page", options.dismiss)
  } else if (kind === "forbidden") {
    if (options.switchAccount) button("Switch account", options.switchAccount)
    else if (options.dismiss) button("Return to page", options.dismiss)
    button("Back to home", home)
  } else {
    button(kind === "broken" && !options.retry ? "Reload page" : "Try again", retry)
    if (options.dismiss) button(options.dismissLabel || "Return to page", options.dismiss)
    else if (kind !== "offline" && !options.hideHome) button("Back to home", home)
  }
  dialog.oncancel = (event) => {
    event.preventDefault()
    if (kind === "slow") close()
    else if (options.dismiss) options.dismiss()
  }
  document.body.append(dialog)
  dialog.showModal()
  return close
}
