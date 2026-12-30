# Authentication rollout

## Before deploying

1. Install the updated server dependencies. On a private terminal in `server`, run `node setup-otp.mjs` for each existing Super Admin ID. Enter the generated setup key in an authenticator app and confirm the current code. The tool runs offline and cannot create accounts.
2. Store the resulting JSON map as the API host's `SUPER_ADMIN_TOTP_KEYS` secret. Merge entries when provisioning more than one operator. Keep seeds out of browser variables, terminal logs, Git and support messages. Secure the recovery copy separately. Do not share one account among operators.
3. Ensure synchronized server clocks. Test on staging. Missing or malformed configuration denies unlocking. There is no password-only fallback. After losing a device, a trusted operator should verify identity independently, rotate the affected key, reset the password with `server/reset-admin.mjs` to revoke elevation, and revoke affected Firebase sessions.
4. Configure Firebase Admin credentials and revocation checks. Enable email enumeration protection and set the password policy in Firebase. Confirm reset mail templates and authorized redirect domains. Verify quotas and abuse controls with the provider. Sign-in, signup and reset links go directly to Firebase. JanSevak does not issue resident reset codes or store resident passwords.

## Enforcement

- A verified Google admin must supply an existing Super Admin ID, password and a six-digit authenticator code. Only the current 30-second interval is accepted. MongoDB consumes the interval and replaces the previous elevated token in one conditional write. Locking or resetting the password does not make a used code valid again.
- Five unlock attempts per verified Firebase UID per 15 minutes, including successful attempts. A secondary per-process IP limit allows 15 failed attempts per 15 minutes. Shared attempt counters are stored in MongoDB. Errors accessing the store deny authorization.
- Browser authentication uses tab-session persistence. API access expires 12 hours after the original Firebase sign-in even if tokens refresh. Sign-out records a server-side block for the UID and sign-in timestamp. Sessions started in the same second share a logout marker. Closing a tab without sign-out does not revoke a copied bearer credential.
- Elevated access lasts 15 minutes. The additional bearer credential is kept in memory, bound to the Firebase session and current admin grant, and replaced on the next successful unlock. Bearer tokens must remain confidential during their lifetime.
- The browser applies separate cooldowns for sign-in, signup, recovery and second-factor submissions. These can be bypassed outside the browser. Firebase enforces provider-side quotas and handles email link expiry and consumption. Already-enrolled Firebase TOTP users can answer a challenge. This does not enroll residents or enable Identity Platform.
- Verify the above with a staging Firebase project and real mail delivery before releasing. Local regression tests use simulated identities and database state.

References include [Firebase quotas](https://firebase.google.com/docs/auth/limits), [session revocation](https://firebase.google.com/docs/auth/admin/manage-sessions), and [Firebase TOTP prerequisites](https://firebase.google.com/docs/auth/web/totp-mfa).

## Legacy credentials

Only the stored scrypt password hash is accepted. There is no automatic upgrade on login. Production startup rejects legacy password fields and missing or malformed super admin hashes. See the operator steps in [Production rollout](PRODUCTION.md).
