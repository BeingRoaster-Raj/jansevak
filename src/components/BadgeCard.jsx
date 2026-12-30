import JanIcon from "./JanIcon"

export default function BadgeCard({ badge, count, next }) {
  const { title, goal, icon } = badge
  const earned = count !== null && count >= goal
  return (
    <li className="bd-card" data-next={next}>
      <JanIcon name={"medal-" + icon} size={78} />
      <div>
        <h3>{title}</h3>
        <p>{goal.toLocaleString()} {goal === 1 ? "report" : "reports"}</p>
        {count !== null && (
          <span className={earned ? "bd-earned" : ""}>
            {earned ? "Earned" : next ? "Up next" : "Locked"}
          </span>
        )}
      </div>
    </li>
  )
}
