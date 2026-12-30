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

export default function Badges({ userId, onLogin, mine }) {
  const count = !userId || mine.loading || mine.error ? null : mine.pagination.total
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
          ) : mine.error ? (
            <>
              <p role="alert">We couldn't load your progress.</p>
              <button className="jsv-login" onClick={mine.refresh}>Try again</button>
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
