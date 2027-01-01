import { useEffect, useLayoutEffect, useRef } from "react"

// A brief API outage need not trigger an 'online' event. Limit automatic retries to
// page reads. Never use this hook on report submissions or login attempts.
const delays = [5000, 15000, 30000]
export function useReadRetry(kind, loading, retry) {
  const count = useRef(0)
  const current = useRef(retry)
  useLayoutEffect(() => {
    current.current = retry
  })
  useEffect(() => {
    if (loading) return
    if (kind !== "unavailable") {
      count.current = 0
      return
    }
    if (count.current >= delays.length || !navigator.onLine) return
    const timer = setTimeout(() => {
      if (!navigator.onLine || document.hidden) return
      count.current++
      current.current()
    }, delays[count.current])
    return () => clearTimeout(timer)
  }, [kind, loading])
}
