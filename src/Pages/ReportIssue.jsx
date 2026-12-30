import { api, accountHeaders } from "../api"
import JanIcon from "../components/JanIcon"
import { Link, useLocation } from "react-router-dom"
import { categories } from "../categories"
import { useState, useEffect } from "react"
import ReportForm from "../components/ReportForm"
import IssueCard from "../components/IssueCard"

function ReportIssue({ userId, onLogin, onCreated, personal }) {
  const category = useLocation().state?.category
  const [issues, setIssues] = useState([])
  const [visibleCount, setVisibleCount] = useState(3)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    fetch(api + "/issues", { signal: controller.signal })
      .then(res => {
        if (!res.ok) throw new Error("Failed to fetch issues")
        return res.json()
      })
      .then(data => {
        if (!Array.isArray(data)) throw new Error("Invalid issue list")
        if (!controller.signal.aborted) {
          setIssues(current => [...current, ...data.filter(issue =>
            !current.some(saved => saved._id === issue._id)
          )])
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true)
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [userId])

  async function submitReport(data) {
    data.set("userId", userId)
    const response = await fetch(api + "/issues", {
      method: "POST",
      headers: await accountHeaders(),
      body: data,
    })
    if (!response.ok) throw new Error("Report failed")
    const issue = await response.json()
    onCreated()
    setIssues(current => [issue, ...current.filter(item => item._id !== issue._id)])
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
        <section>
          <div className="account-row mb-4">
            <h2>Recent issues</h2>
            <Link to="/my-issues" className="jsv-login">Track my issues</Link>
          </div>
          {loadError && <p role="status">Recent issues could not be loaded.</p>}
          {loading && <p role="status">Loading reports...</p>}
          {!loading && !loadError && !issues.length && <p>No issues reported yet.</p>}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {issues.slice(0, visibleCount).map(issue => (
              <IssueCard key={issue._id} {...issue} {...personal.find(item => item._id === issue._id)}
                imageUrl={issue.imageUrl?.startsWith("/uploads/")
                  ? new URL(issue.imageUrl, new URL(api, window.location.origin)).href
                  : issue.imageUrl}
              />
            ))}
          </div>
          {visibleCount < issues.length && (
            <button className="jsv-login mt-5" onClick={() => setVisibleCount(count => count + 3)}>
              Load more issues
            </button>
          )}
        </section>
      </div>
    </div>
  )
}

export default ReportIssue
