// Public Firebase web configuration. Keep Admin SDK credentials on the server.
import { initializeApp } from "firebase/app"
import { initializeAuth, browserSessionPersistence, browserPopupRedirectResolver, GoogleAuthProvider, FacebookAuthProvider } from "firebase/auth"

const firebaseConfig = {
  apiKey: "AIzaSyBjLBz6bZ2UVp7UkdF0IdKx8aGt3T2qLx0",
  authDomain: "jansevak-b2254.firebaseapp.com",
  projectId: "jansevak-b2254",
  messagingSenderId: "1089053095327",
  appId: "1:1089053095327:web:99a4e06f09e92964d379aa"
}

const app = initializeApp(firebaseConfig)
const auth = initializeAuth(app, {
  persistence: browserSessionPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
})

const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: "select_account" })
const facebookProvider = new FacebookAuthProvider()

export { auth, googleProvider, facebookProvider }
