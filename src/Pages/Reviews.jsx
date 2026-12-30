import JanIcon from "../components/JanIcon"
import { api, accountHeaders } from "../api"
import { useEffect, useState } from "react"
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
        <label>Display name<input name="name" required placeholder="Your public name" /></label>
        <label>Rating
          <select name="rating">
            {ratings.map(n => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}
          </select>
        </label>
        <label>Your review
          <textarea name="review" required rows={4} placeholder="What worked well? What could improve?" />
        </label>
        <button className="jsv-login">{saving ? "Posting..." : "Post review"}</button>
      </fieldset>
      {message && <p role="status">{message}</p>}
    </form>
  )
}

export default function Reviews({ session, onLogin }) {
  const [reviews, setReviews] = useState([])
  const [filter, setFilter] = useState(0)
  const [status, setStatus] = useState("loading")
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error()
        return response.json()
      })
      .then(data => {
        if (!Array.isArray(data)) throw new Error()
        if (controller.signal.aborted) return
        setReviews(current => [...current, ...data.filter(item =>
          !current.some(saved => saved._id === item._id)
        )])
        setStatus("ready")
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error")
      })
    return () => controller.abort()
  }, [attempt])

  async function change(method, id, fields) {
    const response = await fetch(id ? endpoint + "/" + encodeURIComponent(id) : endpoint, {
      method,
      headers: { ...await accountHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, userId: session.userId, role: session.role }),
    })
    if (!response.ok) throw new Error()
    if (method === "DELETE") {
      setReviews(list => list.filter(item => item._id !== id))
      return
    }
    const saved = await response.json()
    if (method === "POST") {
      setFilter(0)
      setReviews(list => [saved, ...list.filter(item => item._id !== saved._id)])
    } else {
      setReviews(list => list.map(item => item._id === id ? saved : item))
    }
  }

  const total = reviews.length
  const average = reviews.reduce((sum, item) => sum + Number(item.rating), 0) / total
  const visible = filter ? reviews.filter(item => Number(item.rating) === filter) : reviews

  return (
    <div className="jsv-home rv-page">
      <div className="jsv-wrap">
        <h1><JanIcon name="rating" />Community <span>reviews</span></h1>
        <p>Read what residents think about JanSevak and share your experience.</p>
        <div className="rv-layout">
          <aside>
            <section className="rv-panel">
              <h2>Overall rating</h2>
              {status === "ready" ? (
                <>
                  <div className="rv-score">
                    <strong>{total ? average.toFixed(1) : "–"}</strong>
                    <div>out of 5<p>{total} {total === 1 ? "review" : "reviews"}</p></div>
                  </div>
                  {ratings.map(n => {
                    const count = reviews.filter(item => Number(item.rating) === n).length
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
          <section>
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
                  onClick={() => { setStatus("loading"); setAttempt(n => n + 1) }}>Try again</button>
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
                canManage={Boolean(session.userId) && (session.userId === item.userId || ["admin", "superadmin"].includes(session.role))} />
            ))}
          </section>
        </div>
      </div>
    </div>
  )
}
