import { api } from "../api"
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import BadgePath from "../components/BadgePath"
import BadgeCard from "../components/BadgeCard"
import JanIcon from "../components/JanIcon"
import "../components/badges.css"

const badges = [
  { goal: 1, title: "First report", icon: "flag" },
  { goal: 10, title: "Street scout", icon: "pin" },
  { goal: 50, title: "Local guide", icon: "compass" },
  { goal: 100, title: "Neighbourhood star", icon: "star" },
  { goal: 500, title: "Community pillar", icon: "shield" },
  { goal: 1000, title: "Civic champion", icon: "cup" },
]


async function reportCount(userId, signal) {
  const response = await fetch(api + "/issues/count/" + encodeURIComponent(userId), { signal })
  // Older deployments only expose the report list.
  if (response.status === 404) {
    const list = await fetch(api + "/issues", { signal })
    if (!list.ok) throw new Error()
    const issues = await list.json()
    if (!Array.isArray(issues) || issues.some(issue => !issue?.userId)) throw new Error()
    return issues.filter(issue => issue.userId === userId).length
  }
  if (!response.ok) throw new Error()
  const { contributions } = await response.json()
  if (!Number.isSafeInteger(contributions) || contributions < 0) throw new Error()
  return contributions
}

export default function Badges({ userId, onLogin }) {
  const [count, setCount] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    reportCount(userId, controller.signal)
      .then(value => { if (!controller.signal.aborted) setCount(value) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [userId, attempt])

  const next = count === null ? null : badges.find(badge => count < badge.goal)
  return (
    <div className="jsv-home bd-page">
      <div className="jsv-wrap">
        <header>
          <div>
            <h1>Community <span>badges</span></h1>
            <p>Each issue you report counts towards your next badge.</p>
          </div>
          {count !== null && (
            <Link className="jsv-login" to="/report">Report an issue <JanIcon name="arrow" size={18} /></Link>
          )}
        </header>
        <section className="bd-summary" aria-label="Your progress">
          {!userId ? (
            <>
              <div>
                <h2>Track your reports</h2>
                <p>Log in to see your badges and how many reports you need for the next one.</p>
              </div>
              <button className="jsv-login" onClick={onLogin}>Log in to view progress</button>
            </>
          ) : failed ? (
            <>
              <p role="alert">We couldn't load your progress.</p>
              <button className="jsv-login" onClick={() => {
                setFailed(false)
                setAttempt(value => value + 1)
              }}>Try again</button>
            </>
          ) : count === null ? (
            <p role="status">Counting your reports...</p>
          ) : <BadgePath badges={badges} count={count} next={next} />}
        </section>
        <h2>Badge collection</h2>
        <ul className="bd-grid">
          {badges.map(badge => (
            <BadgeCard key={badge.goal} badge={badge} count={count} next={badge === next} />
          ))}
        </ul>
      </div>
    </div>
  )
}
