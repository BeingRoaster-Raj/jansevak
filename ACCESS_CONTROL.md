# JanSevak access control

The API decides access on each request. Routes under `/api/admin`, `/api/issues`, `/api/reviews` and `/uploads` register through `server/access.js`. Missing or unknown policies prevent startup. Unmatched routes return 404. CORS preflight can return without credentials and does not run application handlers.

| Who | Frontend and server permissions |
| --- | --- |
| Visitor | Home, About, public badge information, the report login prompt and reviews. The API allows the health check at `GET /` and sanitized `GET /api/reviews`. Invalid credentials do not fall back to guest access. |
| Signed-in account | `GET /api/admin/session`, `GET` and `POST /api/issues`, and `POST /api/reviews`. The API assigns authorship from Firebase. |
| Report owner or current admin | Report description, location and photo via the personal or admin list. `GET` and `HEAD /uploads/:name` check the linked report and requester before opening the file. Missing, unlinked and inaccessible files return 404. |
| Report owner | My Issues, badge progress and updates via `GET /api/issues/mine`, `GET /api/issues/count/:userId` and `PATCH /api/issues/:id/read`. Admins have no override for these personal actions. |
| Review author or admin | `PUT` and `DELETE /api/reviews/:id`. The database write includes the ownership filter for residents. Missing and inaccessible reviews both return 404. |
| Current admin | Dashboard lists at `GET /api/admin/issues` and `GET /api/admin/reviews`, `PATCH /api/issues/:id/status`, `DELETE /api/issues/:id`, and the password and authenticator challenge at `POST /api/admin/login`. Requires verified Google sign-in and a current Gmail allowlist entry. |
| Unlocked super admin | `GET` and `POST /api/admin/google`, `DELETE /api/admin/google/:email`, and `POST /api/admin/logout`. The additional credential expires after 15 minutes and is bound to the Firebase UID, email, sign-in time and admin grant. Admins cannot revoke their own grant here. |

See [Authentication setup](AUTHENTICATION.md) before rollout. Signed-in users can revoke their current session with `POST /api/admin/signout`.

## Registration, profiles and permissions

Firebase handles password registration, federated sign-in and password recovery. JanSevak has no local registration, profile-edit or general role-update endpoint. The API ignores display names, profile photos, client role hints and custom permission claims when assigning privileges. A verified Gmail address alone is insufficient. The current sign-in provider must be Google and the address must have a current database grant.

An unlocked super admin can add a Gmail address as an ordinary admin. No web request can create a super admin account or promote an admin to that role. The password and authenticator challenge issues a separate, temporary credential and leaves the Firebase session role unchanged. The server checks that the role and stored password hash still match when writing the elevated session.

Every mutation requires a writable field list. Authentication and role checks run first. Unknown fields, arrays and nested objects are rejected with HTTP 400 before persistence. Multipart reports use the same policy after parsing and before photo storage.

| Action | Accepted fields |
| --- | --- |
| Unlock Super Admin | `username`, `password`, `code` |
| Grant admin access | `email` |
| Create a report | `title`, `description`, `location`, optional `category` and optional file `photo` |
| Change report status | `status` |
| Acknowledge an update | `statusChangedAt` |
| Create a review | `name`, `review`, `rating` |
| Edit a review | `review` |
| Delete, revoke or lock | No body fields |

## Visibility and trust

Signed-in accounts see only the report ID, title, category, status and timestamps in community summaries. The API projects these fields before caching and again when responding. The summary cache uses separate keys from older data. Treat titles as shared.

Report and review routes validate MongoDB IDs after authentication and role checks. Route identifiers select the target. Request bodies cannot reassign ownership, select a different target or attach an existing photo. The API filters private report lists by the verified UID before sorting, pagination and counting. Review changes and notification acknowledgements include the object ID and applicable owner condition in a single database write. Admin email changes require elevation and normalize the target Gmail address. The caller cannot revoke their own grant.

The application has no order or document endpoints. Public reviews retain display names and omit account IDs. Personalized review controls bypass Redis. The browser checks the server session before displaying private pages and does not use a stored role for authorization.

The interactive password reset tool requires terminal and database access. Restrict those credentials to trusted operators. A password reset clears the saved elevated session. Closing the dashboard attempts logout, but network failure may leave the elevated session valid until expiry or replacement.

## Rollout and verification

- Deploy the API and frontend together. Community lists now default to paginated responses. The dashboard uses separate endpoints. Existing super admins must unlock again.
- Serve only the frontend build as static content. Route uploads through Express, remove any public storage aliases and purge previously public cached responses. Updates cannot recall previously downloaded files.
- Firebase ID tokens are verified on every authenticated request. For disabled-account and token revocation checks, provide server-side Application Default Credentials with Firebase Auth access and set `FIREBASE_CHECK_REVOKED=true`. Setting `GOOGLE_APPLICATION_CREDENTIALS` also enables checks. Without these checks a previously issued token can remain usable until expiry. The Google admin allowlist is checked independently on each eligible request.
- Run `npm test` in `server`. Set `TEST_REDIS_URL` to a disposable Redis instance to include cache integration. Tests use local HTTP requests and mock Firebase and database identities. Run `npm run lint` and `npm run build` at the project root.
- Before release, verify sign-in, role removal, photo requests and account switching with staging accounts. Local tests do not establish the configuration of hosting, storage, Firebase or database permissions in production.

## Dashboard pagination and limits

The three admin list endpoints accept page, limit (1 to 50) and q (up to 80 characters of literal search text). They return items, total, page and limit. Older requests to the personal report list without pagination receive at most 50 records. Use explicit pagination for full history. Access checks run before search. Privileged write logs include action, status, time and pseudonymous identifiers. Restrict log access.

In 15 minutes per signed-in account the API allows 10 report attempts, 10 review submissions, 60 review modifications, 240 admin list reads and 30 grant changes. A repeated normalized report from the same account is blocked for one minute, even if the attachment changes. A failed database write can hold the reservation until expiry. Check My Issues before retrying.
