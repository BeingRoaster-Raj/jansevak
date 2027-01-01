import { ReadProblem } from "../recovery/Recovery"
import ReportPhoto from "../components/ReportPhoto"
import AdminList from "../components/AdminList"
import JanIcon from "../components/JanIcon"
import { statuses } from "../issueStatus"
import SuperAdmin from "../components/SuperAdmin"
import { useState } from "react"
import { useAdminPage } from "../useAdminPage"
import { useDebouncedSearch } from "../useDebouncedSearch"
import { request } from "../api"

const names = { issues: "Issues", reviews: "Reviews", admin: "Super Admin" }

export default function AdminDashboard({ session, onExpired, superSession }) {
  const [tab, setTab] = useState("issues")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const { search, setSearch, query } = useDebouncedSearch()
  const tabs = Object.keys(names)

  const issues = useAdminPage("/admin/issues", tab === "issues" ? query : "", onExpired)
  const reviews = useAdminPage("/admin/reviews", tab === "reviews" ? query : "", onExpired)
  const active = tab === "issues" ? issues : reviews
  const { rows, pagination } = active

  function reload() {
    setMessage("")
    issues.refresh()
    reviews.refresh()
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
      issues.refresh()
    }, "Status saved. The reporter can see the update in My Issues.")
  }

  function remove(item) {
    const title = item.title || item.name
    if (!window.confirm("Permanently delete this " + tab.slice(0,-1) + " (" + title + ")?")) return
    perform(async () => {
      await request("/" + tab + "/" + encodeURIComponent(item._id), "DELETE")
      active.refresh()
    }, "Deleted successfully.")
  }

  return (
    <div className="jsv-home admin-page">
      {tab !== "admin" && <ReadProblem loading={rows === undefined} error={active.problem} retry={active.refresh} />}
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
              {names[path]} {path !== "admin" && <strong>{(path === "issues" ? issues : reviews).total ?? "-"}</strong>}
            </button>
          ))}
        </div>
        {tab === "admin" ? <SuperAdmin superSession={superSession} email={session.username} onExpired={onExpired} /> : (
        <section data-paged-list>
          <div className="account-row">
            <h2>{names[tab]}</h2>
            <input type="search" maxLength={80} aria-label="Search records" placeholder="Search records"
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <p role="status">{message}</p>
          {rows === undefined && <p>Loading records...</p>}
          {rows === null && <p role="alert">Unable to load records. Select Refresh to try again.</p>}
          {rows?.length === 0 && <p>{query ? "No matching records." : "No records yet."}</p>}
          {rows && <AdminList key={tab + query} rows={rows} pagination={pagination} label={names[tab]} busy={busy}>
            {item => (
            <article className="account-row" key={item._id}>
              <div>
                <h3>{item.username || item.title || item.name}</h3>
                {tab === "issues" && <p>{item.category} &middot; {item.location}</p>}
                {tab === "issues" && item.imageUrl && item.photoTag && (
                  <p><strong>Photo location</strong> {item.photoTag.replace(",", ", ")}</p>
                )}
                {tab === "reviews" && <p>{item.rating} / 5 stars</p>}
                <p>{item.description || item.review}</p>
                {tab === "issues" && item.imageUrl && (
                  <div className="max-w-xs"><ReportPhoto key={item.imageUrl} path={item.imageUrl} alt={item.title} /></div>
                )}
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
