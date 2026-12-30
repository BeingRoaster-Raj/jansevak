import { useCallback, useEffect, useState } from "react"
import { request } from "./api"

export function useMyIssues(userId, path) {
  const [data, setData] = useState(null)
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])

  useEffect(() => {
    if (!userId) {
      setData(null)
      return
    }
    const controller = new AbortController()
    let timer
    let fetching = false
    async function load() {
      if (fetching || document.hidden || controller.signal.aborted) return
      clearTimeout(timer)
      fetching = true
      try {
        const issues = await request("/issues/mine", "GET", undefined,
          AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]))
        if (!Array.isArray(issues)) throw new Error()
        if (!controller.signal.aborted) setData({ userId, issues, error: false })
      } catch {
        if (!controller.signal.aborted) setData(old => ({
          userId, issues: old?.userId === userId ? old.issues : [], error: true,
        }))
      } finally {
        fetching = false
        if (!controller.signal.aborted) timer = setTimeout(load, 15000)
      }
    }
    load()
    document.addEventListener("visibilitychange", load)
    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", load)
    }
  }, [userId, revision, path])

  const current = data && data.userId === userId ? data : null
  return { issues: current?.issues || [], loading: !current, error: current?.error, refresh }
}
