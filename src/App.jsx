import { Connection, Recovery, RouteError, ReadProblem } from "./recovery/Recovery"
import { useSession } from "./recovery/useSession"
import MyIssues from "./Pages/MyIssues"
import { useMyIssues } from "./useMyIssues"
import { request } from "./api"
import { signOut } from "firebase/auth"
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
  const [showLogin, setShowLogin] = useState(false)
  const closeLogin = useCallback(() => setShowLogin(false), [])
  const {session, setSession, problem, setProblem, retry} = useSession(closeLogin)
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

  const endAdmin = useCallback(() => {
    setSession({})
    setProblem("auth")
  }, [setSession, setProblem])

  async function logout() {
    await superSession.current?.()
    try {
      await request("/admin/signout", "POST", undefined, AbortSignal.timeout(4000))
    } catch (error) {
      if (error.status !== 401) alert("Could not confirm server sign-out. Signing out on this device.")
    }
    try { await signOut(auth); return true } catch { alert("Could not sign out. Please try again."); return false }
  }

  async function switchAccount() {
    if (auth.currentUser && !(await logout())) return
    navigate("/", {replace:true})
    setShowLogin(true)
  }

  const openLogin = () => setShowLogin(true)
  // Recovery dialogs mount outside the root so the startup scene stays beneath them.
  if (!session) return <><ReadProblem loading retry={retry} /><Connection /></>
  if (problem && problem !== "auth") return <>
    <Recovery kind={problem} retry={retry} switchAccount={switchAccount}
      home={() => {setProblem("auth");navigate("/", {replace:true})}} />
    <Connection />
  </>

  return (
    <div id="page-top" className="flex flex-col min-h-screen">
      <Connection />
      {problem === "auth" && <p role="status" className="text-center p-3">Could not verify your session. <button className="underline" onClick={retry}>Retry</button> or <button className="underline" onClick={logout}>Sign out</button></p>}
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
                : <RouteError kind="forbidden" switchAccount={switchAccount} />
            }
          />
          <Route path="*" element={<RouteError kind="missing" />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}

export default App
