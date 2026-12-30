import Pagination from "./Pagination"

export default function AdminList({ rows, pagination, label, busy, children }) {
  return (
    <>
      {rows.map(children)}
      <Pagination {...pagination} label={label} disabled={busy} />
    </>
  )
}
