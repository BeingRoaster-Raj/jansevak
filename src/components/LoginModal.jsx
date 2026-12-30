import JanIcon from "./JanIcon"
import { useEffect, useRef, useState } from "react"
import { auth, googleProvider, facebookProvider } from "../Firebase"
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth"
import "./account.css"

const labels = { login: "Log in", signup: "Create account", reset: "Send reset email" }
const messages = {
  "auth/invalid-credential": "Check your email and password.",
  "auth/email-already-in-use": "This email already has an account. Try logging in.",
  "auth/weak-password": "Choose a stronger password.",
  "auth/unauthorized-domain": "This address is not enabled in Firebase. Try localhost or contact the site owner.",
  "auth/operation-not-allowed": "This sign-in method is not enabled. Try another method.",
  "auth/popup-closed-by-user": "The login window was closed.",
  "auth/popup-blocked": "Allow pop-ups for this site and try again.",
  "auth/too-many-requests": "Too many attempts. Try again later.",
}

export default function LoginModal({ onClose, onGoogleStart }) {
  const dialog = useRef(null)
  const [mode, setMode] = useState("login")
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const reset = mode === "reset"
  useEffect(() => {
    const modal = dialog.current
    modal.showModal()
    return () => modal.close()
  }, [])

  function switchTo(value) {
    setMode(value)
    setNotice("")
  }

  async function run(action) {
    if (busy) return
    setBusy(true)
    setNotice("")
    try {
      await action()
      if (reset) setNotice("If an account exists, check your inbox for a reset link.")
      else onClose()
    } catch (error) {
      setNotice(messages[error.code] || (error.status ? error.message : "Could not connect. Check your connection and try again."))
    } finally {
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const login = form.get("login").trim()
    const password = form.get("password")
    run(async () => {
      if (reset) await sendPasswordResetEmail(auth, login)
      else if (mode === "signup") await createUserWithEmailAndPassword(auth, login, password)
      else await signInWithEmailAndPassword(auth, login, password)
    })
  }

  return (
    <dialog className="account" ref={dialog} aria-labelledby="login-heading"
      onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
      <div className="account-row">
        <h2 id="login-heading"><JanIcon name="login" />{labels[mode]}</h2>
        <button aria-label="Close" disabled={busy} onClick={onClose}>&times;</button>
      </div>
      <fieldset disabled={busy}>
        <form key={mode} onSubmit={submit}>
          <label>Email
            <input name="login" type="email" autoComplete="username" required />
          </label>
          {!reset && <label>Password
            <input name="password" type="password" minLength={mode === "signup" ? 6 : undefined}
              autoComplete={mode === "signup" ? "new-password" : "current-password"} required />
          </label>}
          <button className="account-primary">{busy ? "Please wait..." : labels[mode]}</button>
        </form>
        {notice && <p role="status">{notice}</p>}
        {mode === "login" && <button onClick={() => switchTo("reset")}>Forgot password?</button>}
        {!reset && (
          <div className="account-row">
            <button onClick={() => run(() => { onGoogleStart(); return signInWithPopup(auth, googleProvider) })}>Google</button>
            <button onClick={() => run(() => signInWithPopup(auth, facebookProvider))}>Facebook</button>
          </div>
        )}
        {mode === "login" && <p>Approved admins can sign in with Google.</p>}
        <div className="account-row">
          {mode === "login" ? <>
            <button onClick={() => switchTo("signup")}>Create account</button>
          </> : <button onClick={() => switchTo("login")}>Back to login</button>}
        </div>
      </fieldset>
    </dialog>
  )
}
