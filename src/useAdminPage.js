import { useEffect, useState } from "react"
import { request } from "./api"

const limit = 10

export function useAdminPage(path, query, onExpired, token) {
  const [selection, setSelection] = useState(null)
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState(null)
  const current = selection?.query === query ? selection.page : 1
  const url = path + "?" + new URLSearchParams({ page: current, limit, q: query })
  const key = JSON.stringify([url, version])
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
    request(url, "GET", undefined, signal, token).then(data => {
      if (controller.signal.aborted) return
      if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.total)) throw new Error()
      const last = Math.max(1, Math.ceil(data.total / limit))
      if (current > last) return setSelection({ query, page: last })
      setResult({ key, items: data.items, total: data.total })
    }).catch(error => {
      if (controller.signal.aborted) return
      if ([401, 403].includes(error.status)) return onExpired(error.status)
      setResult({ key, items: null, problem:error })
    })
    const reconnect = () => setVersion(old => old + 1)
    window.addEventListener("online", reconnect)
    return () => {
      controller.abort()
      window.removeEventListener("online", reconnect)
    }
  }, [key, url, path, query, current, onExpired, token])

  const displayed = result?.key === key ? result : null
  return {
    rows: displayed?.items, total: displayed?.total, problem: displayed?.problem,
    refresh: () => setVersion(old => old + 1),
    pagination: { page: current, total: displayed?.total ?? 0, limit,
      onPage: page => setSelection({ query, page }) },
  }
}
