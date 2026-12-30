import { useState } from "react"
import Pagination from "./Pagination"

const limit = 10

export default function AdminList({ rows, label, busy, children }) {
  const [selected, setSelected] = useState(1)
  const page = Math.min(selected, Math.max(1, Math.ceil(rows.length / limit)))
  return (
    <>
      {rows.slice((page - 1) * limit, page * limit).map(children)}
      <Pagination label={label} page={page} total={rows.length} limit={limit}
        onPage={setSelected} disabled={busy} />
    </>
  )
}
