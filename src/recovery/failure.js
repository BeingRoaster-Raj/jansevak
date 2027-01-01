// Only transient transport errors and page-level HTTP failures need a full screen.
// Form validation, authentication challenges and rate limits keep their local messages.
export function failureKind(error) {
  if (error?.name === "AbortError") return null
  if (error?.status === 403) return "forbidden"
  if (error?.status === 404) return "missing"
  if (error?.status === 500) return "broken"
  if (error?.status === 408 || (error?.status >= 501 && error.status !== 507)) return "unavailable"
  if (
    error?.name === "TimeoutError" ||
    error?.code === "auth/network-request-failed" ||
    error instanceof TypeError
  )
    return "unavailable"
  if (error instanceof SyntaxError) return "broken"
  return null
}

export function httpError(response) {
  return Object.assign(new Error("Request failed"), { status: response.status })
}

// Stop waiting even when the Firebase SDK is still resolving a token.
export function bounded(promise, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    if (signal.aborted) abort()
    else signal.addEventListener("abort", abort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort))
  })
}
