import { ReadProblem } from "../recovery/Recovery"
import AdminList from "./AdminList"
import JanIcon from "./JanIcon"
import { useCallback, useEffect, useState } from "react"
import { useAdminPage } from "../useAdminPage"
import { useDebouncedSearch } from "../useDebouncedSearch"
import { request } from "../api"

export default function SuperAdmin({ email, onExpired, superSession }) {
  const [token, setToken] = useState("")
  const [expires, setExpires] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const { search, setSearch, query } = useDebouncedSearch()

  useEffect(() => {
    if (!token) return
    let closing
    function close() {
      closing ??= request("/admin/logout", "POST", undefined, AbortSignal.timeout(4000), token).catch(() => {})
      return closing
    }
    const timer = setTimeout(() => {
      setToken("")
      setMessage("Super Admin session expired. Sign in again.")
    }, Math.max(0, expires - Date.now()))
    superSession.current = close
    return () => {
      clearTimeout(timer)
      superSession.current = null
      close()
    }
  }, [token, expires, superSession])

  function lock() {
    setToken("")
    setMessage("")
    setSearch("")
  }

  const expired = useCallback(status => {
    setToken("")
    setMessage("Sign in again to unlock Super Admin.")
    if (status === 401) onExpired()
  }, [onExpired])
  const list = useAdminPage(token ? "/admin/google" : "", query, expired, token)

  async function perform(action) {
    setBusy(true)
    setMessage("")
    try {
      await action()
    } catch (error) {
      if (token && error.status === 401) return onExpired()
      if (error.status === 403) lock()
      setMessage(error.status ? error.message : "Unable to complete this action. Try again.")
    } finally {
      setBusy(false)
    }
  }

  function unlock(event) {
    event.preventDefault()
    const form = event.currentTarget
    const credentials = Object.fromEntries(new FormData(form))
    perform(async () => {
      form.reset()
      const data = await request("/admin/login", "POST", credentials)
      if (!data?.token || data.role !== "superadmin") throw new Error()
      list.refresh()
      setExpires(Date.parse(data.expires))
      setToken(data.token)
    })
  }

  function grant(event) {
    event.preventDefault()
    const form = event.currentTarget
    const address = new FormData(form).get("email").trim().toLowerCase()
    if (!window.confirm("Grant " + address + " permission to manage issues and reviews?")) return
    perform(async () => {
      await request("/admin/google", "POST", { email: address }, undefined, token)
      list.refresh()
      setSearch("")
      form.reset()
      setMessage("Admin access granted.")
    })
  }

  function revoke(address) {
    if (!window.confirm("Remove admin access for " + address + "? They can still sign in as a resident.")) return
    perform(async () => {
      await request("/admin/google/" + encodeURIComponent(address), "DELETE", undefined, undefined, token)
      list.refresh()
      setMessage("Admin access removed.")
    })
  }

  return (
    <section data-paged-list>
      {!token ? (
        <div className="admin-unlock">
          <h2><JanIcon name="login" />Super Admin login</h2>
          <p>Use your ID, password and current authenticator code. Access lasts 15 minutes.</p>
          <form onSubmit={unlock}>
            <label>Super Admin ID
              <input name="username" maxLength={128} autoComplete="username" required />
            </label>
            <label>Password
              <input type="password" name="password" maxLength={1024} autoComplete="current-password" required />
            </label>
            <label>Authenticator code
              <input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
                autoComplete="one-time-code" required />
            </label>
            <button className="jsv-login" disabled={busy}>{busy ? "Checking..." : "Log in as Super Admin"}</button>
          </form>
        </div>
      ) : (
        <>
          <div className="account-row">
            <h2>Manage Google admins</h2>
            <button disabled={busy} onClick={lock}>Lock Super Admin</button>
          </div>
          <div className="admin-grants">
            <p>Google admins can manage issues and reviews.</p>
            <form className="account-row" onSubmit={grant}>
              <input name="email" type="email" maxLength={74} aria-label="Gmail address" placeholder="name@gmail.com" required />
              <button className="jsv-login" disabled={busy}>Grant access</button>
            </form>
          </div>
          <input type="search" maxLength={80} aria-label="Search admins" placeholder="Search admins"
            value={search} onChange={e => setSearch(e.target.value)} />
          {list.rows === undefined && <p>Loading admins...</p>}
          <ReadProblem loading={list.rows === undefined} error={list.problem} retry={list.refresh} />
          {list.rows === null && <button onClick={list.refresh}>Retry loading admins</button>}
          {list.rows?.length === 0 && <p>No matching admins.</p>}
          <AdminList key={query} rows={list.rows ?? []} pagination={list.pagination} label="Google admins" busy={busy}>
            {item => (
            <article className="account-row" key={item._id}>
              <div><h3>{item.username}</h3></div>
              {item.username === email ? <span>Current account</span> :
                <button disabled={busy} onClick={() => revoke(item.username)}>Remove access</button>}
            </article>
            )}
          </AdminList>
        </>
      )}
      <p role="status">{message}</p>
    </section>
  )
}
