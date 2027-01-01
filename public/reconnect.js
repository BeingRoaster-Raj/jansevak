// This page has no application state. Retry only the current navigation.
if (document.body.dataset.page === "offline") {
  const retry = () => window.location.reload()
  window.addEventListener("online", retry, { once: true })
  document.querySelector(".actions a").addEventListener("click", (event) => {
    event.preventDefault()
    retry()
  })
} else {
  const back = document.querySelector(".actions button")
  if (history.length < 2) back.remove()
  else back.onclick = () => history.back()
}
