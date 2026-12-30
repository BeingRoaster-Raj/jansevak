import AdminList from "./AdminList"
import JanIcon from "./JanIcon"
import { useEffect, useMemo, useState } from "react"
import { useDebouncedSearch } from "../useDebouncedSearch"
import { request } from "../api"

export default function SuperAdmin({ email, onExpired }) {
  const [token, setToken] = useState("")
  const [admins, setAdmins] = useState([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const { search, setSearch, query } = useDebouncedSearch()

  useEffect(() => {
    if (!token) return
    return () => { request("/admin/logout", "POST", undefined, undefined, token).catch(() => {}) }
  }, [token])

  function lock() {
    setToken("")
    setAdmins([])
    setMessage("")
    setSearch("")
  }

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
      const data = await request("/admin/login", "POST", credentials)
      form.reset()
      if (!data?.token || data.role !== "superadmin") throw new Error()
      const list = await request("/admin/google", "GET", undefined, undefined, data.token)
      if (!Array.isArray(list)) throw new Error()
      setAdmins(list)
      setToken(data.token)
    })
  }

  function grant(event) {
    event.preventDefault()
    const form = event.currentTarget
    const address = new FormData(form).get("email").trim().toLowerCase()
    if (!window.confirm("Grant " + address + " permission to manage issues and reviews?")) return
    perform(async () => {
      const account = await request("/admin/google", "POST", { email: address }, undefined, token)
      setAdmins(list => [...list, account])
      setSearch("")
      form.reset()
      setMessage("Admin access granted.")
    })
  }

  function revoke(address) {
    if (!window.confirm("Remove admin access for " + address + "? They can still sign in as a resident.")) return
    perform(async () => {
      await request("/admin/google/" + encodeURIComponent(address), "DELETE", undefined, undefined, token)
      setAdmins(list => list.filter(item => item.username !== address))
      setMessage("Admin access removed.")
    })
  }

  const visible = useMemo(() => query
    ? admins.filter(item => item.username.toLowerCase().includes(query))
    : admins, [admins, query])
  return (
    <section data-paged-list>
      {!token ? (
        <div className="admin-unlock">
          <h2><JanIcon name="login" />Super Admin login</h2>
          <p>Enter your Super Admin ID and password to manage Google admin access.</p>
          <form onSubmit={unlock}>
            <label>Super Admin ID
              <input name="username" autoComplete="username" required />
            </label>
            <label>Password
              <input type="password" name="password" autoComplete="current-password" required />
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
              <input name="email" type="email" aria-label="Gmail address" placeholder="name@gmail.com" required />
              <button className="jsv-login" disabled={busy}>Grant access</button>
            </form>
          </div>
          <input type="search" aria-label="Search admins" placeholder="Search admins"
            value={search} onChange={e => setSearch(e.target.value)} />
          {!visible.length && <p>No matching admins.</p>}
          <AdminList key={query} rows={visible} label="Google admins" busy={busy}>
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
