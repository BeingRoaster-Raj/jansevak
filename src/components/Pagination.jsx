import "./pagination.css"

export default function Pagination({ page, total, limit, onPage, label, disabled = false }) {
  const pages = Math.ceil(total / limit)
  if (pages < 2) return null
  const start = Math.max(1, Math.min(page - 1, pages - 2))
  const numbers = Array.from({ length: Math.min(3, pages) }, (_, i) => start + i)

  function go(event, next) {
    const section = event.currentTarget.closest("[data-paged-list]")
    onPage(next)
    if (section && section.getBoundingClientRect().top < 0) {
      section.scrollIntoView({ block: "start" })
    }
  }

  return (
    <nav className="jsv-pagination" aria-label={label + " pages"}>
      <span aria-live="polite">{(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}</span>
      <div>
        <button type="button" disabled={disabled || page === 1}
          aria-label="Previous page" onClick={e => go(e, page - 1)}>‹</button>
        {numbers.map(n => (
          <button type="button" key={n} aria-label={"Page " + n} disabled={disabled}
            aria-current={page === n ? "page" : undefined} onClick={e => go(e, n)}>{n}</button>
        ))}
        <button type="button" disabled={disabled || page === pages}
          aria-label="Next page" onClick={e => go(e, page + 1)}>›</button>
      </div>
    </nav>
  )
}
