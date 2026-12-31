import ReportPhoto from "./ReportPhoto"
import { useState } from "react"
import { format } from "timeago.js"
import { request } from "../api"
import { statuses } from "../issueStatus"
import "./issues.css"

export default function IssueCard({ _id, title, description, category, location, imageUrl, photoTag,
  createdAt, status = statuses[0], statusChangedAt, statusUnread, refresh }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const stage = statuses.indexOf(status)

  async function markRead() {
    setBusy(true)
    setError(false)
    try {
      await request("/issues/" + _id + "/read", "PATCH", { statusChangedAt })
    } catch {
      setError(true)
    } finally {
      refresh()
      setBusy(false)
    }
  }

  return (
    <article className="issue-card" data-unread={Boolean(refresh && statusUnread)}>
      {imageUrl && <ReportPhoto key={imageUrl} path={imageUrl} alt={title} />}
      <div className="issue-details">
        <div className="account-row">
          <strong>{category}</strong>
          <span className="issue-stage" data-stage={stage}>{status}</span>
        </div>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
        {location && <p><strong>Location</strong> {location}</p>}
        {imageUrl && photoTag && <p><strong>Photo location</strong> {photoTag.replace(",", ", ")}</p>}
        {refresh && <ol aria-label="Report progress">
          {statuses.map((label, index) => (
            <li key={label} data-reached={index <= stage} aria-current={stage === index ? "step" : undefined}>
              {label}
            </li>
          ))}
        </ol>}
        <small>
          {createdAt && <time dateTime={createdAt}>Reported {format(createdAt)}</time>}
          {statusChangedAt && <time dateTime={statusChangedAt}>Updated {new Date(statusChangedAt).toLocaleString()}</time>}
        </small>
        {refresh && statusUnread && (
          <div className="account-row issue-update">
            <strong>New update</strong>
            <button disabled={busy} onClick={markRead}>{busy ? "Saving..." : "Mark as read"}</button>
          </div>
        )}
        {error && statusUnread && <p role="alert">Could not mark this update as read. Try again.</p>}
      </div>
    </article>
  )
}
