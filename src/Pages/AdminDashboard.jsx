import AdminList from "../components/AdminList"
import JanIcon from "../components/JanIcon"
import { statuses } from "../issueStatus"
import SuperAdmin from "../components/SuperAdmin"
import { useEffect, useMemo, useState } from "react"
import { useDebouncedSearch } from "../useDebouncedSearch"
import { request } from "../api"

const names = { issues: "Issues", reviews: "Reviews", admin: "Super Admin" }

export default function AdminDashboard({ session, onExpired }) {
  const [tab, setTab] = useState("issues")
  const [records, setRecords] = useState({})
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const { search, setSearch, query } = useDebouncedSearch()
  const tabs = Object.keys(names)

  useEffect(() => {
    const controller = new AbortController()
    const paths = ["issues", "reviews"]
    async function load() {
      try {
        const current = await request("/admin/session", "GET", undefined, controller.signal)
        if (controller.signal.aborted) return
        if (current?.role !== session.role || current.userId !== session.userId) return onExpired()
      } catch (error) {
        if (controller.signal.aborted) return
        if ([401, 403].includes(error.status)) return onExpired()
        setRecords({ issues: null, reviews: null, admin: null })
        return
      }
      for (const path of paths) {
        request("/" + path, "GET", undefined, controller.signal)
          .then(data => {
            if (!Array.isArray(data)) throw new Error()
            if (!controller.signal.aborted) setRecords(old => ({ ...old, [path]: data }))
          })
          .catch(error => {
            if (controller.signal.aborted) return
            if ([401, 403].includes(error.status)) return onExpired()
            setRecords(old => ({ ...old, [path]: null }))
          })
      }
    }
    load()
    return () => controller.abort()
  }, [refresh, onExpired, session.role, session.userId])

  function reload() {
    setMessage("")
    setRecords({})
    setRefresh(value => value + 1)
  }

  async function perform(action, success) {
    setBusy(true)
    setMessage("")
    try {
      await action()
      setMessage(success)
    } catch (error) {
      if ([401, 403].includes(error.status)) return onExpired()
      setMessage(error.status ? error.message : "Could not confirm the change. Refresh to check.")
    } finally {
      setBusy(false)
    }
  }

  function changeStatus(item, status) {
    perform(async () => {
      const saved = await request("/issues/" + item._id + "/status", "PATCH", { status })
      if (saved?.status !== status) throw new Error()
      setRecords(old => ({
        ...old,
        issues: old.issues.map(row => row._id === item._id ? saved : row),
      }))
    }, "Status saved. The reporter can see the update in My Issues.")
  }

  function remove(item) {
    const title = item.title || item.name
    if (!window.confirm("Permanently delete this " + tab.slice(0,-1) + " (" + title + ")?")) return
    perform(async () => {
      await request("/" + tab + "/" + encodeURIComponent(item._id), "DELETE")
      setRecords(old => ({ ...old, [tab]: old[tab].filter(row => row._id !== item._id) }))
    }, "Deleted successfully.")
  }

  const rows = useMemo(() => {
    if (!query) return records[tab]
    return records[tab]?.filter(item =>
      [item.username, item.title, item.name, item.description, item.location, item.category, item.status, item.review]
        .join(" ").toLowerCase().includes(query)
    )
  }, [records, tab, query])

  return (
    <div className="jsv-home admin-page">
      <div className="jsv-wrap">
        <header className="account-row">
          <div>
            <h1><JanIcon name="admin" />Admin <span>dashboard</span></h1>
            <p>Signed in as {session.username} ({session.role})</p>
          </div>
          {tab !== "admin" && <button className="jsv-login" disabled={busy} onClick={reload}>Refresh</button>}
        </header>
        <div className="admin-tabs">
          {tabs.map(path => (
            <button key={path} disabled={busy} aria-pressed={tab === path} onClick={() => {
              setTab(path)
              setSearch("")
              setMessage("")
            }}>
              {names[path]} {path !== "admin" && <strong>{records[path]?.length ?? "-"}</strong>}
            </button>
          ))}
        </div>
        {tab === "admin" ? <SuperAdmin key={refresh} email={session.username} onExpired={onExpired} /> : (
        <section data-paged-list>
          <div className="account-row">
            <h2>{names[tab]}</h2>
            <input type="search" aria-label="Search records" placeholder="Search records"
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <p role="status">{message}</p>
          {records[tab] === undefined && <p>Loading records...</p>}
          {records[tab] === null && <p role="alert">Unable to load records. Select Refresh to try again.</p>}
          {rows?.length === 0 && <p>{query ? "No matching records." : "No records yet."}</p>}
          {rows && <AdminList key={tab + query} rows={rows} label={names[tab]} busy={busy}>
            {item => (
            <article className="account-row" key={item._id}>
              <div>
                <h3>{item.username || item.title || item.name}</h3>
                {tab === "issues" && <p>{item.category} &middot; {item.location}</p>}
                {tab === "reviews" && <p>{item.rating} / 5 stars</p>}
                <p>{item.description || item.review}</p>
              </div>
              {tab === "issues" && (
                <label className="issue-select">Status
                  <select disabled={busy} value={item.status || statuses[0]}
                    aria-label={"Status for " + item.title}
                    onChange={event => changeStatus(item, event.target.value)}>
                    {statuses.map(value => <option key={value}>{value}</option>)}
                  </select>
                </label>
              )}
              <button disabled={busy} onClick={() => remove(item)}>Delete</button>
            </article>
            )}
          </AdminList>}
        </section>
        )}
      </div>
    </div>
  )
}
