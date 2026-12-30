import { usePagedList } from "./usePagedList"

export function useMyIssues(userId) {
  const { items, ...state } = usePagedList("/issues/mine", {
    enabled: Boolean(userId), owner: userId,
  })
  return { ...state, issues: items }
}
