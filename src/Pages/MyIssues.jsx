import { ReadProblem } from "../recovery/Recovery"
import Pagination from "../components/Pagination"
import JanIcon from "../components/JanIcon"
import { Link } from "react-router-dom"
import IssueCard from "../components/IssueCard"

export default function MyIssues({ issues, loading, error, problem, refresh, unread, pagination }) {
  return (
    <div className="jsv-home jsv-reports my-issues">
      <ReadProblem loading={loading} error={problem} retry={refresh} allowDismiss />
      <div className="jsv-wrap" data-paged-list>
        <header className="account-row">
          <h1><JanIcon name="report" />My <span>Issues</span></h1>
          <Link className="jsv-login" to="/report">Report an issue</Link>
        </header>
        <div className="account-row mb-6">
          <p role="status">
            {loading ? "Loading your reports..." : error ? "Could not refresh your reports." :
              unread ? unread + (unread === 1 ? " new status update" : " new status updates") :
                "Your reports are up to date."}
          </p>
          <button onClick={refresh}>Refresh</button>
        </div>
        {!loading && !error && !issues.length && <p>Your submitted issues will appear here.</p>}
        <div className="grid gap-5 md:grid-cols-2">
          {issues.map(issue => (
            <IssueCard key={issue._id} {...issue} refresh={refresh} />
          ))}
        </div>
        <Pagination {...pagination} label="My issues" />
      </div>
    </div>
  )
}
