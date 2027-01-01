import { useReadRetry } from "./useReadRetry"
import { Component, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { useNavigate } from "react-router-dom"
import { showFailure } from "./view"
import { failureKind } from "./failure"

function subscribe(listener) {
  window.addEventListener("online", listener)
  window.addEventListener("offline", listener)
  return () => {
    window.removeEventListener("online", listener)
    window.removeEventListener("offline", listener)
  }
}
const online = () => navigator.onLine

// Own a single top-level offline dialog. Reconnecting refreshes reads, never mutations.
export function Connection() {
  const connected = useSyncExternalStore(subscribe, online)
  useEffect(() => {
    if (connected) return
    return showFailure("offline", {
      retry: () => window.dispatchEvent(new Event("online")),
    })
  }, [connected])
  return null
}

export function Recovery({ kind, ...actions }) {
  const latest = useRef(actions)
  useLayoutEffect(() => {
    latest.current = actions
  })
  useLayoutEffect(() => {
    if (!kind) return
    // Avoid restarting the illustration or moving focus on unrelated renders.
    const options = { ...latest.current }
    for (const key of Object.keys(options)) {
      if (typeof options[key] === "function") options[key] = () => latest.current[key]?.()
    }
    return showFailure(kind, options)
  }, [kind])
  return null
}

export function RouteError({ kind, switchAccount }) {
  const navigate = useNavigate()
  const home = () => navigate("/", { replace: true })
  return (
    <Recovery
      kind={kind}
      home={home}
      switchAccount={switchAccount}
      back={window.history.state?.idx > 0 ? () => navigate(-1) : undefined}
    />
  )
}

export function ReadProblem({ loading, error, retry, allowDismiss = false }) {
  const [slow, setSlow] = useState(false)
  const [ignored, setIgnored] = useState(null)
  const connected = useSyncExternalStore(subscribe, online)
  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setSlow(true), 8000)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [loading])
  const kind = loading ? (slow ? "slow" : null) : failureKind(error)
  const visible = connected && !(error && ignored === error)
  useReadRetry(visible ? kind : null, loading, retry)
  if (!visible || !kind) return null
  return <Recovery kind={kind} retry={retry} dismiss={allowDismiss ? () => setIgnored(error) : undefined} />
}

export class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <Recovery kind="broken" /> : this.props.children
  }
}
