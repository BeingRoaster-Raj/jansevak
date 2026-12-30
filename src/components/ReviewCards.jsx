import { useState } from "react"
import { format } from "timeago.js"

export default function ReviewCard({ item, canManage, onChange }) {
  const { _id, name, review, rating, createdAt } = item
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(review)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function save(method) {
    if (method === "DELETE" && !window.confirm("Permanently delete this review?")) return
    setBusy(true)
    setError("")
    try {
      await onChange(method, _id, method === "PUT" ? { review: draft.trim() } : undefined)
      setEditing(false)
    } catch {
      setError("Could not save this change. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="rv-panel">
      <div className="rv-row">
        <div className="rv-author">
          <span aria-hidden="true">{name?.trim().charAt(0).toUpperCase()}</span>
          <div><h3>{name}</h3>{createdAt && <time dateTime={createdAt}>{format(createdAt)}</time>}</div>
        </div>
        <span className="rv-stars" role="img" aria-label={rating + " out of 5 stars"}>
          {[1,2,3,4,5].map(n => <b key={n} className={n <= rating ? "rv-lit" : ""}>&#9733;</b>)}
        </span>
      </div>
      {editing
        ? <textarea aria-label="Edit review" maxLength={2000} rows={4} disabled={busy} value={draft} onChange={e => setDraft(e.target.value)} />
        : <p>{review}</p>}
      {canManage && (
        <fieldset disabled={busy} className="rv-actions">
          {editing ? <>
            <button disabled={!draft.trim()} onClick={() => save("PUT")}>Save</button>
            <button onClick={() => { setEditing(false); setError("") }}>Cancel</button>
          </> : <>
            <button onClick={() => { setDraft(review); setEditing(true); setError("") }}>Edit</button>
            <button className="rv-delete" onClick={() => save("DELETE")}>Delete</button>
          </>}
        </fieldset>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  )
}
