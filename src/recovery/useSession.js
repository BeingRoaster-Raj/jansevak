import { useReadRetry } from "./useReadRetry"
import { useEffect, useState } from "react"
import { onAuthStateChanged } from "firebase/auth"
import { auth } from "../Firebase"
import { request } from "../api"
import { failureKind } from "./failure"

// Retry the read without replaying login. Ignore stale completions after an account change.
export function useSession(onUser) {
  const [session, setSession] = useState(null)
  const [problem, setProblem] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const retry = () => {
    setProblem(null)
    setSession(null)
    setAttempt((n) => n + 1)
  }
  useReadRetry(problem, !session, retry)
  useEffect(() => {
    let active = true
    let controller
    let failed = false,
      pending = true
    function fail(error) {
      if (!active) return
      pending = false
      failed = true
      setSession({})
      setProblem(failureKind(error) ?? "auth")
    }
    const timer = setTimeout(() => {
      if (active && !controller) fail(new DOMException("Sign-in timed out", "TimeoutError"))
    }, 30000)
    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        if (!active) return
        clearTimeout(timer)
        controller?.abort()
        controller = new AbortController()
        const { signal } = controller
        failed = false
        setProblem(null)
        try {
          localStorage.removeItem("role")
          localStorage.removeItem("userId")
        } catch {
          /* Browser storage may be disabled. No client roles are trusted. */
        }
        pending = Boolean(user)
        if (!user) {
          setSession({})
          return
        }
        onUser()
        setSession(null)
        try {
          const data = await request("/admin/session", "GET", undefined, signal)
          if (signal.aborted) return
          if (data?.userId !== user.uid || !["user", "admin"].includes(data.role)) throw new Error()
          pending = false
          setSession(data)
        } catch (error) {
          if (!signal.aborted) fail(error)
        }
      },
      fail,
    )
    function reconnect() {
      if (failed || pending) retry()
    }
    window.addEventListener("online", reconnect)
    return () => {
      active = false
      clearTimeout(timer)
      controller?.abort()
      unsubscribe()
      window.removeEventListener("online", reconnect)
    }
  }, [attempt, onUser])
  return { session, setSession, problem, setProblem, retry }
}
