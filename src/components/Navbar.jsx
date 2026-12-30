import { useEffect, useRef, useState } from "react"
import { NavLink } from "react-router-dom"
import Brand from "./Brand"
import JanIcon from "./JanIcon"

export default function Navbar({ role, unread, onLogin, onLogout }) {
  const [open, setOpen] = useState(false)
  const bar = useRef(null)
  const toggle = useRef(null)
  const links = [
    ["/", "Home"],
    ["/report", "Report Issue"],
    ["/reviews", "Reviews"],
    ...(role ? [["/my-issues", "My Issues"]] : []),
    ["/badges", "Badges"],
    ["/about", "About"],
    ...(role === "admin" ? [["/admin-dashboard", "Admin"]] : []),
  ]

  useEffect(() => {
    if (!open) return
    function dismiss(event) {
      if (!bar.current.contains(event.target)) setOpen(false)
    }
    function escape(event) {
      if (event.key === "Escape") {
        setOpen(false)
        toggle.current.focus()
      }
    }
    document.addEventListener("pointerdown", dismiss)
    document.addEventListener("focusin", dismiss)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("pointerdown", dismiss)
      document.removeEventListener("focusin", dismiss)
      document.removeEventListener("keydown", escape)
    }
  }, [open])

  return (
    <header className="jsv-header">
      <div
        className="jsv-navbox"
        ref={bar}
        onClick={(event) => {
          if (event.target.closest("a")) setOpen(false)
        }}
      >
        <Brand loading="eager" />
        <button
          className="jsv-menu"
          ref={toggle}
          aria-label="Menu"
          aria-expanded={open}
          aria-controls="primary-links"
          onClick={() => setOpen(!open)}
        >
          <JanIcon name={open ? "close" : "menu"} size={18} />
          {!open && unread > 0 && (
            <span className="issues-count">{unread}</span>
          )}
        </button>
        <nav
          aria-label="Main"
          id="primary-links"
          className={open ? "jsv-links is-open" : "jsv-links"}
        >
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end>
              <JanIcon name={label} size={18} />
              {label}
              {to === "/my-issues" && unread > 0 && (
                <span
                  className="issues-count"
                  aria-label={unread + " unread updates"}
                >
                  {unread}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <button
          className="jsv-signin"
          onClick={() => {
            setOpen(false)
            if (role) onLogout()
            else onLogin()
          }}
        >
          <JanIcon name="user" size={18} />
          {role
            ? role === "admin"
              ? "Admin · Logout"
              : "User · Logout"
            : "Login / Signup"}
        </button>
      </div>
    </header>
  )
}
