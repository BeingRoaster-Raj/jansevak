import { useEffect, useRef, useState } from "react"

export function useDebouncedSearch() {
  const [search, setInput] = useState("")
  const [query, setQuery] = useState("")
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  function setSearch(value) {
    setInput(value)
    clearTimeout(timer.current)
    const next = value.trim().toLowerCase()
    if (!next) {
      setQuery("")
    } else {
      timer.current = setTimeout(() => setQuery(next), 300)
    }
  }

  return { search, setSearch, query }
}
