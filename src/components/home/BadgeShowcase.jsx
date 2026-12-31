import { useState } from "react"
import { Link } from "react-router-dom"
import { badges } from "../../badges"
import JanIcon from "../JanIcon"
import "./BadgeShowcase.css"

export default function BadgeShowcase() {
  const [index, setIndex] = useState(0)
  const current = badges[index]
  const at = offset => (index + offset + badges.length) % badges.length

  return (
    <section className="jsv-wrap badge-showcase" aria-labelledby="badge-heading">
      <div className="badge-intro">
        <span>Community badges</span>
        <h2 id="badge-heading">Earn your first badge</h2>
        <p>Spot a broken street light or an overflowing bin? Your first report unlocks a badge. Browse all six milestones.</p>
        <Link to="/badges" className="jsv-primary">Explore badges <JanIcon name="arrow" size={18} /></Link>
      </div>
      <div className="badge-picker" role="group" aria-label="Browse badge milestones">
        <div className="badge-stage">
          {[-1, 0, 1].map(offset => {
            const badge = badges[at(offset)]
            if (!offset) return (
              <div key="featured" className="badge-featured">
                <JanIcon key={badge.icon} name={"medal-" + badge.icon} size={140} />
              </div>
            )
            return (
              <button key={offset} type="button" onClick={() => setIndex(at(offset))}
                aria-label={(offset < 0 ? "Previous badge, " : "Next badge, ") + badge.title}>
                <JanIcon name={"medal-" + badge.icon} size={74} />
                <JanIcon name="arrow" size={18} />
              </button>
            )
          })}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <strong>{current.title}</strong>
          <span>{current.goal.toLocaleString("en-IN")} {current.goal === 1 ? "report" : "reports"}</span>
        </div>
        <div className="badge-dots" aria-hidden="true">
          {badges.map((badge, i) => <i key={badge.icon} data-active={i === index} />)}
        </div>
      </div>
    </section>
  )
}
