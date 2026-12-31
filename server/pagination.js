export function pageOptions(query) {
  if (query.page === undefined && query.limit === undefined) return null
  for (const value of [query.page, query.limit]) {
    if (value !== undefined && (typeof value !== "string" || !/^[1-9][0-9]{0,8}$/.test(value))) return false
  }
  const page = Number(query.page ?? 1)
  const limit = Number(query.limit ?? 6)
  if (!Number.isSafeInteger(page) || page < 1 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
      !Number.isSafeInteger((page - 1) * limit)) return false
  return { page, limit }
}

export async function readPage(model, filter, { page, limit }, { mine = false, rating } = {}) {
  const reviews = rating !== undefined
  const order = mine ? { updatedAt: -1, _id: -1 } : { createdAt: -1, _id: -1 }
  // Apply ownership before branching. Ratings, in contrast, summarize all reviews.
  const base = [{ $match: filter }, { $sort: order }]
  const matchRating = rating ? [{ $match: { rating } }] : []
  const itemsFor = n => [
    ...matchRating,
    { $skip: (n - 1) * limit },
    { $limit: limit },
    // Aggregation bypasses schema projections, including select:false.
    ...(!reviews ? [{ $project: { photoData: 0, photoSize: 0, ...(!mine && { statusUnread: 0 }) } }] : []),
  ]
  const summary = reviews
    ? { _id: "$rating", count: { $sum: 1 } }
    : { _id: null, count: { $sum: 1 } }
  if (mine) summary.unread = { $sum: { $cond: ["$statusUnread", 1, 0] } }

  const [{ items, groups }] = await model.aggregate([
    ...base,
    { $facet: { items: itemsFor(page), groups: [{ $group: summary }] } },
  ])
  const total = groups.reduce((sum, group) =>
    !rating || group._id === rating ? sum + group.count : sum, 0)
  const last = Math.max(1, Math.ceil(total / limit))
  const result = { items, total, page: Math.min(page, last), limit }
  if (mine) result.unread = groups[0]?.unread ?? 0
  if (reviews) result.counts = Object.fromEntries(groups.map(group => [group._id, group.count]))

  // A deletion can remove the requested page. Fetch only the new last page.
  if (total && page > last) {
    result.items = await model.aggregate([...base, ...itemsFor(last)])
  }
  return result
}

// The model, projection and search fields come from the route, never the browser.
export function adminList(model, columns, grants = false) {
  return async (req, res) => {
    const { page = "1", limit = "10", q = "" } = req.query
    const options = pageOptions({ page, limit })
    if (!options || typeof q !== "string" || q.length > 80 || [...q].some(char => char.charCodeAt(0) < 32)) {
      return res.status(400).json({ message: "Invalid list options." })
    }
    const text = q.trim()
    const match = text ? {
      $or: columns.map(field => ({ [field]: { $regex: text.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, "\\$&"), $options: "i" } })),
    } : {}
    const project = Object.fromEntries(columns.map(field => [field, 1]))
    if (!grants) Object.assign(project, { createdAt: 1 })
    if (columns.includes("title")) Object.assign(project, { imageUrl: 1, photoTag: 1 })
    if (columns.includes("review")) project.rating = 1
    const [{ items, counts }] = await model.aggregate([
      { $match: match }, { $sort: grants ? { _id: 1 } : { createdAt: -1, _id: -1 } },
      { $facet: {
        items: [{ $skip: (options.page - 1) * options.limit }, { $limit: options.limit }, { $project: project }],
        counts: [{ $count: "total" }],
      } },
    ], { maxTimeMS: 5000 })
    res.json({
      ...options, total: counts[0]?.total ?? 0,
      items: grants ? items.map(({ _id }) => ({ _id, username: _id, role: "admin" })) : items,
    })
  }
}
