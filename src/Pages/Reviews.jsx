import { ReadProblem } from "../recovery/Recovery"
import Pagination from "../components/Pagination"
import { usePagedList } from "../usePagedList"
import JanIcon from "../components/JanIcon"
import { api, accountHeaders } from "../api"
import { useState } from "react"
import ReviewCard from "../components/ReviewCards"
import "../components/reviews.css"

const endpoint = api + "/reviews"
const ratings = [5, 4, 3, 2, 1]

function Composer({ onPost }) {
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const data = new FormData(form)
    const name = data.get("name").trim()
    const review = data.get("review").trim()
    if (!name || !review) return setMessage("Enter your name and review.")
    setSaving(true)
    setMessage("")
    try {
      await onPost({ name, review, rating: Number(data.get("rating")) })
      form.reset()
      setMessage("Your review was posted.")
    } catch {
      setMessage("Could not post your review. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="rv-panel rv-compose" onSubmit={submit} onChange={() => setMessage("")}>
      <h2>Write a review</h2>
      <fieldset disabled={saving}>
        <label>Display name<input name="name" maxLength={100} required placeholder="Your public name" /></label>
        <label>Rating
          <select name="rating">
            {ratings.map(n => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}
          </select>
        </label>
        <label>Your review
          <textarea name="review" maxLength={2000} required rows={4} placeholder="What worked well? What could improve?" />
        </label>
        <button className="jsv-login">{saving ? "Posting..." : "Post review"}</button>
      </fieldset>
      {message && <p role="status">{message}</p>}
    </form>
  )
}

export default function Reviews({ session, onLogin }) {
  const [filter, updateFilter] = useState(0)
  const { items: visible, counts, loading, error, problem, setPage, refresh, pagination } =
    usePagedList("/reviews", { rating: filter, authenticated: Boolean(session.userId) })
  const status = loading ? "loading" : error ? "error" : "ready"

  function setFilter(value) {
    updateFilter(value)
    setPage(1)
  }

  async function change(method, id, fields) {
    const response = await fetch(id ? endpoint + "/" + encodeURIComponent(id) : endpoint, {
      method, signal: AbortSignal.timeout(30000),
      redirect: "error", cache: "no-store", headers: { ...await accountHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    })
    if (!response.ok) throw new Error()
    if (method === "POST") setFilter(0)
    refresh()
  }

  const total = Object.values(counts).reduce((sum, count) => sum + count, 0)
  const average = ratings.reduce((sum, n) => sum + n * (counts[n] || 0), 0) / (total || 1)

  return (
    <div className="jsv-home rv-page">
      <ReadProblem loading={loading} error={problem} retry={refresh} allowDismiss />
      <div className="jsv-wrap">
        <h1><JanIcon name="rating" />Community <span>reviews</span></h1>
        <p>Read what residents think about JanSevak and share your experience.</p>
        <div className="rv-layout">
          <aside>
            <section className="rv-panel">
              <h2>Overall rating</h2>
              {status === "ready" || total > 0 ? (
                <>
                  <div className="rv-score">
                    <strong>{total ? average.toFixed(1) : "–"}</strong>
                    <div>out of 5<p>{total} {total === 1 ? "review" : "reviews"}</p></div>
                  </div>
                  {ratings.map(n => {
                    const count = counts[n] || 0
                    return (
                      <button key={n} className="rv-bar" aria-pressed={filter === n}
                        aria-label={n + " stars, " + count + " reviews"}
                        onClick={() => setFilter(filter === n ? 0 : n)}>
                        <span>{n} <b aria-hidden="true">&#9733;</b></span>
                        <span className="rv-track"><span style={{ width: (100 * count / (total || 1)) + "%" }} /></span>
                        {count}
                      </button>
                    )
                  })}
                </>
              ) : <p>{status === "loading" ? "Loading ratings..." : "Rating unavailable"}</p>}
            </section>
            {session.userId ? <Composer onPost={fields => change("POST", null, fields)} /> : (
              <section className="rv-panel rv-invite">
                <h2>Share your experience</h2>
                <p>How did reporting an issue go for you?</p>
                <button className="jsv-login" onClick={onLogin}>Log in to write a review</button>
              </section>
            )}
          </aside>
          <section data-paged-list>
            <div className="rv-row">
              <h2>Latest reviews</h2>
              <select aria-label="Filter by rating" value={filter} onChange={e => setFilter(Number(e.target.value))}>
                <option value={0}>All ratings</option>
                {ratings.map(n => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}
              </select>
            </div>
            <div aria-live="polite">
              {status === "loading" && <p className="rv-panel">Loading reviews...</p>}
              {status === "error" && (
                <div className="rv-panel">Could not load reviews. <button className="rv-link"
                  onClick={refresh}>Try again</button>
                </div>
              )}
              {status === "ready" && !visible.length && (
                <div className="rv-panel">
                  {filter ? <>No {filter}-star reviews yet. <button className="rv-link" onClick={() => setFilter(0)}>Show all</button></>
                    : "No reviews yet. Be the first to share your experience."}
                </div>
              )}
            </div>
            {visible.map(item => (
              <ReviewCard key={item._id} item={item} onChange={change}
                canManage={item.canManage === true} />
            ))}
            <Pagination {...pagination} label="Reviews" />
          </section>
        </div>
      </div>
    </div>
  )
}
