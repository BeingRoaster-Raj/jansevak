import JanIcon from "./JanIcon"
import { useEffect, useRef, useState } from "react"
import { auth, googleProvider, facebookProvider } from "../Firebase"
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, getMultiFactorResolver, TotpMultiFactorGenerator } from "firebase/auth"
import { allowAttempt, clearAttempts, authNotice, recoveryNotice } from "../loginAttempts"
import "./account.css"

const labels = { login: "Log in", signup: "Create account", reset: "Send reset email" }
const messages = {
  "auth/invalid-credential": "Check your email and password.",
  "auth/invalid-verification-code": "Check your current authenticator code.",
  "auth/code-expired": "This code expired. Enter a fresh code.",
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
  const [factor, setFactor] = useState(null)
  const reset = mode === "reset"
  useEffect(() => {
    const modal = dialog.current
    modal.showModal()
    return () => modal.close()
  }, [])

  function switchTo(value) {
    setFactor(null)
    setMode(value)
    setNotice("")
  }

  async function run(action) {
    if (busy) return
    const kind = factor ? "factor" : mode
    if (!allowAttempt(kind)) return setNotice("Too many attempts. Wait 15 minutes before trying again.")
    setBusy(true)
    setNotice("")
    try {
      await action()
      if (reset) setNotice(recoveryNotice)
      else {
        clearAttempts(kind)
        clearAttempts(mode)
        onClose()
      }
    } catch (error) {
      if (error.code === "auth/multi-factor-auth-required") {
        const resolver = getMultiFactorResolver(auth, error)
        const hint = resolver.hints.find(item => item.factorId === TotpMultiFactorGenerator.FACTOR_ID)
        if (hint) setFactor({ resolver, uid: hint.uid })
        else setNotice("This account requires an unsupported verification method.")
        return
      }
      setNotice(authNotice(kind, error.code) || messages[error.code] || "Could not complete this request. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (factor) {
      const code = form.get("code")
      event.currentTarget.reset()
      return run(() => factor.resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(factor.uid, code)))
    }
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
        <h2 id="login-heading"><JanIcon name="login" />{factor ? "Verify sign-in" : labels[mode]}</h2>
        <button aria-label="Close" disabled={busy} onClick={onClose}>&times;</button>
      </div>
      <fieldset disabled={busy}>
        {factor ? <>
          <form onSubmit={submit}>
            <label>Authenticator code
              <input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required />
            </label>
            <button className="account-primary">Verify</button>
          </form>
          <button onClick={() => switchTo("login")}>Back to login</button>
          {notice && <p role="status">{notice}</p>}
        </> : <>
        <form key={mode} onSubmit={submit}>
          <label>Email
            <input name="login" type="email" autoComplete="username" required />
          </label>
          {!reset && <label>Password
            <input name="password" type="password" minLength={mode === "signup" ? 12 : undefined}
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
        </>}
      </fieldset>
    </dialog>
  )
}
