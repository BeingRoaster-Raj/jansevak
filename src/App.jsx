import MyIssues from "./Pages/MyIssues"
import { useMyIssues } from "./useMyIssues"
import { request } from "./api"
import { onAuthStateChanged, signOut } from "firebase/auth"
import { auth } from "./Firebase"
import LoginModal from "./components/LoginModal"
import { useCallback, useEffect, useRef, useState } from "react"
import { Routes, Route, Navigate, useNavigate, useLocation, useNavigationType } from "react-router-dom"

import Navbar from "./components/Navbar"
import Footer from "./components/Footer"
import HeroBackdrop from "./components/home/HeroBackdrop"

// Pages
import Home from "./Pages/Home"
import ReportIssue from "./Pages/ReportIssue"
import Reviews from "./Pages/Reviews"
import About from "./Pages/About"
import AdminDashboard from "./Pages/AdminDashboard"
import Badges from "./Pages/Badges"

function App() {
  const navigate = useNavigate()
  const superSession = useRef(null)
  const redirectOnLogin = useRef(false)
  const [accessError, setAccessError] = useState(false)
  const [session, setSession] = useState(null)
  const [showLogin, setShowLogin] = useState(false)
  const role = session?.role
  const location = useLocation()
  const isHome = location.pathname === "/"
  const navigation = useNavigationType()
  const mine = useMyIssues(session?.userId)

  useEffect(() => {
    if (location.hash === "#how-it-works") {
      document.getElementById("how-it-works")?.scrollIntoView()
    } else if (navigation !== "POP" && !location.hash) window.scrollTo(0, 0)
  }, [location, navigation])

  useEffect(() => {
    if (session?.userId && redirectOnLogin.current) {
      redirectOnLogin.current = false
      if (role === "admin") navigate("/admin-dashboard")
    }
  }, [session, role, navigate])

  useEffect(() => {
    let active = true
    let revision = 0
    const unsubscribe = onAuthStateChanged(auth, async user => {
      const version = ++revision
      localStorage.removeItem("role")
      localStorage.removeItem("userId")
      setAccessError(false)
      if (user) {
        setShowLogin(false)
        setSession(null)
        try {
          const data = await request("/admin/session")
          if (!active || version !== revision) return
          if (data?.userId !== user.uid || !["user", "admin"].includes(data.role)) throw new Error()
          setSession(data)
        } catch {
          if (!active || version !== revision) return
          setSession({})
          setAccessError(true)
        }
        return
      }
      setSession({})
    })
    return () => { active = false; unsubscribe() }
  }, [])

  const endAdmin = useCallback(() => {
    setSession({})
    setAccessError(true)
  }, [])

  async function logout() {
    await superSession.current?.()
    try {
      await request("/admin/signout", "POST", undefined, AbortSignal.timeout(4000))
    } catch (error) {
      if (error.status !== 401) alert("Could not confirm server sign-out. Signing out on this device.")
    }
    try { await signOut(auth) } catch { alert("Could not sign out. Please try again.") }
  }

  const openLogin = () => setShowLogin(true)
  // The inline loader in index.html stays visible while the root is empty.
  if (!session) return null

  return (
    <div id="page-top" className="flex flex-col min-h-screen">
      {accessError && <p role="status" className="text-center p-3">Could not verify your session. <button className="underline" onClick={() => window.location.reload()}>Retry</button> or <button className="underline" onClick={logout}>Sign out</button></p>}
      <Navbar key={location.pathname} unread={mine.unread} role={role} onLogin={openLogin} onLogout={logout} />
      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
          onGoogleStart={() => { redirectOnLogin.current = true }}
        />
      )}
      <main className={isHome ? "jsv-home-main" : "flex-grow jsv-inner-page"}>
        {!isHome && (
          <div className="jsv-page-backdrop">
            <HeroBackdrop />
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/report" element={<ReportIssue privateReports={session.privateReports === true} personal={mine.issues} onCreated={mine.refresh} key={session.userId} userId={session.userId} onLogin={openLogin} />} />
          <Route path="/my-issues" element={session.userId ? <MyIssues {...mine} /> : <Navigate to="/" replace />} />
          <Route path="/reviews" element={<Reviews key={session.userId} session={session} onLogin={openLogin} />} />
          <Route path="/about" element={<About />} />
          <Route path="/badges" element={<Badges mine={mine} key={session.userId} userId={session.userId} onLogin={openLogin} />} />

          {/* Protected Admin Route */}
          <Route
            path="/admin-dashboard"
            element={
              role === "admin"
                ? <AdminDashboard superSession={superSession} key={session.userId} session={session} onExpired={endAdmin} />
                : <Navigate to="/" replace />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}

export default App
