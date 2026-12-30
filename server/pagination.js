export function pageOptions(query) {
  if (query.page === undefined && query.limit === undefined) return null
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
    // Aggregation bypasses Mongoose's select:false on statusUnread.
    ...(!mine && !reviews ? [{ $project: { statusUnread: 0 } }] : []),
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
