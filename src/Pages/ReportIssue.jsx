import { ReadProblem } from "../recovery/Recovery"
import { bounded, httpError } from "../recovery/failure"
import Pagination from "../components/Pagination"
import { usePagedList } from "../usePagedList"
import { api, accountHeaders, request } from "../api"
import JanIcon from "../components/JanIcon"
import { Link, useLocation } from "react-router-dom"
import { categories } from "../categories"
import ReportForm from "../components/ReportForm"
import IssueCard from "../components/IssueCard"

function ReportIssue({ privateReports, userId, onLogin, onCreated, personal }) {
  const category = useLocation().state?.category
  const { items: issues, loading, error: loadError, problem, refresh, setPage, pagination } =
    usePagedList("/issues", { authenticated: true, enabled: Boolean(userId) && privateReports })

  const personalById = new Map(personal.map(issue => [issue._id, issue]))

  async function submitReport(data) {
    // Recheck before transmitting a photo or address in case the API rolled back.
    const current = await request("/admin/session")
    if (current?.privateReports !== true || current.userId !== userId) {
      const error = new Error("Incompatible report service")
      error.userMessage = "Private reporting is unavailable. Your report has not been sent."
      throw error
    }
    const signal = AbortSignal.timeout(60000)
    const headers = await bounded(accountHeaders(), signal)
    signal.throwIfAborted()
    const response = await fetch(api + "/issues", {
      method: "POST",
      redirect: "error", cache: "no-store", headers, signal,
      body: data,
    })
    if (!response.ok) {
      const error = httpError(response)
      if ([400, 409, 413, 415, 429, 507].includes(response.status)) {
        const result = await response.json().catch(() => null)
        if (typeof result?.message === "string") error.userMessage = result.message
      }
      throw error
    }
    onCreated()
    setPage(1)
    refresh()
  }

  if (userId && !privateReports) {
    return (
      <section className="jsv-home jsv-gate">
        <div role="status">
          <h2>Reporting is temporarily paused</h2>
          <p>Private photo and location storage is being updated. Please try again later.</p>
          <div className="jsv-buttons"><Link className="jsv-primary" to="/">Back to home</Link></div>
        </div>
      </section>
    )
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
      <ReadProblem loading={loading} error={problem} retry={refresh} allowDismiss />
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
              <IssueCard key={issue._id} {...issue} {...personalById.get(issue._id)} />
            ))}
          </div>
          <Pagination {...pagination} label="Recent issues" />
        </section>
      </div>
    </div>
  )
}

export default ReportIssue
