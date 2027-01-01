import { httpError } from "./recovery/failure"
import { useCallback, useEffect, useState } from "react"
import { api, request } from "./api"

const limit = 6

// Allow the frontend and API to be deployed separately.
function asPage(data, page, rating) {
  if (!Array.isArray(data)) {
    if (!Array.isArray(data?.items)) throw new Error("Invalid list")
    return data
  }
  const counts = {}
  for (const item of data) {
    if (item.rating) counts[item.rating] = (counts[item.rating] || 0) + 1
  }
  const rows = rating ? data.filter(item => Number(item.rating) === rating) : data
  page = Math.min(page, Math.max(1, Math.ceil(rows.length / limit)))
  return {
    items: rows.slice((page - 1) * limit, page * limit), total: rows.length,
    page, counts, unread: data.filter(item => item.statusUnread).length,
  }
}

export function usePagedList(path, { rating = 0, owner, authenticated = Boolean(owner), enabled = true } = {}) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const refresh = useCallback(() => setRevision(n => n + 1), [])
  const url = path + "?" + new URLSearchParams({ page, limit, ...(rating ? { rating } : {}) })
  const key = JSON.stringify([url, owner, revision])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let timer
    let fetching = false
    async function load() {
      if (fetching || controller.signal.aborted || (owner && document.hidden)) return
      clearTimeout(timer)
      fetching = true
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
        let data
        if (authenticated) {
          data = await request(url, "GET", undefined, signal)
        } else {
          const response = await fetch(api + url, { signal })
          if (!response.ok) throw httpError(response)
          data = await response.json()
        }
        if (controller.signal.aborted) return
        const next = asPage(data, page, rating)
        if (next.page !== page) setPage(next.page)
        setResult({ ...next, key, owner })
      } catch (problem) {
        if (!controller.signal.aborted) setResult(old => ({
          ...(!authenticated && old?.key === key ? old : {}), key, owner, error: true, problem,
        }))
      } finally {
        fetching = false
        if (owner && !controller.signal.aborted) timer = setTimeout(load, 15000)
      }
    }
    load()
    window.addEventListener("online", refresh)
    if (owner) document.addEventListener("visibilitychange", load)
    return () => {
      controller.abort()
      clearTimeout(timer)
      window.removeEventListener("online", refresh)
      document.removeEventListener("visibilitychange", load)
    }
  }, [key, enabled, url, owner, page, rating, authenticated, refresh])

  const current = enabled && result?.key === key ? result : null
  const previous = enabled && result?.owner === owner ? result : null
  return {
    items: current?.items ?? [], loading: enabled && !current, error: current?.error, problem: current?.problem,
    counts: previous?.counts ?? {}, unread: previous?.unread ?? 0, refresh, setPage,
    pagination: { page, total: previous?.total ?? 0, limit, onPage: setPage, disabled: !current },
  }
}
