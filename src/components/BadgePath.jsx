export default function BadgePath({ badges, count, next }) {
  const earned = badges.filter(badge => count >= badge.goal).length
  const remaining = next && next.goal - count
  return (
    <>
      <div className="bd-stat">
        <strong>{count.toLocaleString()}</strong>Reports submitted
      </div>
      <div className="bd-stat">
        <strong>{earned} / {badges.length}</strong>Badges earned
      </div>
      <div className="bd-target">
        {next ? (
          <>
            <h2>Next badge &middot; {next.title}</h2>
            <progress aria-label={next.title} value={count} max={next.goal} />
            <p>{remaining} more {remaining === 1 ? "report" : "reports"} to go</p>
          </>
        ) : (
          <>
            <h2>All badges earned</h2>
            <p>You've reached every reporting milestone.</p>
          </>
        )}
      </div>
    </>
  )
}
