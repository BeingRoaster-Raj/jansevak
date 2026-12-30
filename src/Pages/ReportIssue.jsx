import Pagination from "../components/Pagination"
import { usePagedList } from "../usePagedList"
import { api, accountHeaders } from "../api"
import JanIcon from "../components/JanIcon"
import { Link, useLocation } from "react-router-dom"
import { categories } from "../categories"
import ReportForm from "../components/ReportForm"
import IssueCard from "../components/IssueCard"

function ReportIssue({ userId, onLogin, onCreated, personal }) {
  const category = useLocation().state?.category
  const { items: issues, loading, error: loadError, refresh, setPage, pagination } =
    usePagedList("/issues", { enabled: Boolean(userId) })

  const personalById = new Map(personal.map(issue => [issue._id, issue]))

  async function submitReport(data) {
    data.set("userId", userId)
    const response = await fetch(api + "/issues", {
      method: "POST",
      headers: await accountHeaders(),
      body: data,
    })
    if (!response.ok) {
      const error = new Error("Report failed")
      if ([400, 413, 415, 429].includes(response.status)) {
        const result = await response.json().catch(() => null)
        if (typeof result?.message === "string") error.userMessage = result.message
      }
      throw error
    }
    onCreated()
    setPage(1)
    refresh()
  }

  if (!userId) {
    const selected = categories.includes(category)
    return (
      <section className="jsv-home jsv-gate">
        <div>
          <span className="jsv-kicker">
            <JanIcon name={selected ? category : "pin"} size={20} />
            {selected ? category : "Report an issue"}
          </span>
          <h2><JanIcon name="login" />Log in to report an issue</h2>
          <p>{selected
            ? "We will keep your category selected while you log in."
            : "Once you are logged in, you can describe the issue, add a location and include a photo."}</p>
          <div className="jsv-buttons">
            <button className="jsv-login" onClick={onLogin}>Log in to continue</button>
            <Link to="/" className="jsv-secondary">Back to home</Link>
          </div>
        </div>
      </section>
    )
  }

  return (
    <div className="jsv-home jsv-reports">
      <div className="jsv-wrap">
        <ReportForm category={category} onSubmit={submitReport} />
        <section data-paged-list>
          <div className="account-row mb-4">
            <h2>Recent issues</h2>
            <Link to="/my-issues" className="jsv-login">Track my issues</Link>
          </div>
          {loadError && <p role="status">Recent issues could not be loaded. <button onClick={refresh}>Retry</button></p>}
          {loading && <p role="status">Loading reports...</p>}
          {!loading && !loadError && !issues.length && <p>No issues reported yet.</p>}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {issues.map(issue => (
              <IssueCard key={issue._id} {...issue} {...personalById.get(issue._id)}
                imageUrl={issue.imageUrl?.startsWith("/uploads/")
                  ? new URL(issue.imageUrl, new URL(api, window.location.origin)).href
                  : issue.imageUrl}
              />
            ))}
          </div>
          <Pagination {...pagination} label="Recent issues" />
        </section>
      </div>
    </div>
  )
}

export default ReportIssue
