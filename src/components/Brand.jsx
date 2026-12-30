import { Link } from "react-router-dom"
import JanIcon from "./JanIcon"
import "./footer.css"

export default function Brand({ loading }) {
  return (
    <Link className="jsv-word" to="/">
      <JanIcon name="pin" size={42} loading={loading} />
      <span>
        Jan<b>Sevak</b>
      </span>
    </Link>
  )
}
