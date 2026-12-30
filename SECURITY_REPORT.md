# JanSevak security review and local remediation

**Release status** Local changes only in the nested checkout based on b375be9. No deployment, remote changes or production data migration. This report distinguishes earlier controls in the working tree from this round of changes. Evidence references the resulting files. Findings describe risk, not observed exploitation.

## Architecture

The React/Vite browser receives public configuration and authenticates through Firebase. Express verifies bearer tokens and reloads Google admin grants from MongoDB. Elevated grant management additionally requires a session-bound credential issued after a password and authenticator check. MongoDB stores issues, reviews, permissions, login state and attempt counters. Redis caches shared list data. The API mediates private filesystem photos. Optional browser geolocation sends rounded coordinates to Nominatim. Hosting, identity providers, database operators and the external geocoder are distinct trust boundaries.

## Findings and disposition

| Severity | Evidence | Impact and disposition |
|---|---|---|
| Critical advisories | server/package.json lines 20-27 and server/package-lock.json | The original backend audit reported 10 advisories including 3 critical, 6 high and 1 moderate. Seven affected the runtime dependency tree. Reachability was not established. Updated Express, Mongoose, Sharp and transitive packages. Removed the unused direct MongoDB driver and browser project Multer dependency. Both lockfile audits now report zero. |
| High, operational | PRODUCTION.md lines 5-12 and server/server.js lines 16-25 | The older checkout used a highly privileged database account and the default test database. Credential compromise could affect other data. Production refuses excessive permissions. Confirm the actual database, restrict access and retire the broad credential after migration. Hosted identity remains unverified. |
| High, conditional | server/auth.js lines 23-40 and server/readiness.js lines 9-26 | Legacy password comparison allowed continued reliance on readable passwords if present. Only hashes are now accepted. Production blocks legacy records and invalid authenticator configuration. No production record count was obtained. |
| High, historical privacy | Older checkout upload history, outside this project's working tree | Earlier review found 15 tracked uploads. Existing copies may retain private information. Restrict access, assess distribution and plan separate approved removal and retention work. No history was rewritten. |
| Medium | server/routes/admins.js lines 25-46, server/routes/Issues.js line 90, server/pagination.js lines 51-78 | Unbounded dashboard and legacy lists increased database and browser resource use. Added server pagination, projections, bounded literal search and query limits. Counts and substring search still require work on large collections. |
| Medium | server/security.js lines 76-79, server/authState.js lines 14-48 and server/routes/reviews.js lines 39-60 | Repeated requests could consume resources and inflate contributions. Added per-process IP limits, shared account budgets and a one-minute duplicate report reservation. Existing badge rules remain. Distinct spam and multiple accounts remain possible. |
| Medium | server/reportImages.js lines 84-129 | Accepted photos could exhaust disk over time. Added a 256 MiB reserve and cleanup for eligible legacy images. Concurrent writes can race this check. Enforce volume quotas and retention separately. |
| Medium, privacy | src/components/ReportForm.jsx lines 41-50 | Optional reverse geocoding sends location off-site. Added a notice, rounded coordinates, omitted credentials and limited the referrer to the origin. Manual entry remains available. Rounded coordinates can still identify a location. |
| Low, accountability | server/audit.js lines 8-24 and server/access.js | Added structured privileged write events with hashed identifiers, status and timestamp. Restrict log access and retention. Hashes are pseudonyms and the application does not guarantee log delivery. |

## Coverage of the 30 requested categories

| Categories | Evidence and limits |
|---|---|
| 1 Broken access control, 2 IDOR/BOLA, 8 privilege escalation, 17 row-level security, 29 mass assignment | Existing deny-by-default registration, ownership selectors and role checks in server/access.js lines 12-75 and server/auth.js lines 56-98. Added field bounds. Negative tests exercise object isolation, grant changes and disallowed fields. Native SQL row policies are inapplicable to MongoDB. |
| 3 Exposed API keys, 13 environment exposure | tools/check-secrets.mjs lines 8-40, tools/client-config.mjs and vite.config.js. Added authenticator checks and blocked loopback build targets. Reviewed public Firebase configuration is permitted. Pattern checks cannot prove absence of secrets. Verify key restrictions, history and secret stores separately. |
| 4 Price manipulation, 5 negative quantity, 6 fake payment, 7 coupon and reward abuse | Commerce and coupons are inapplicable. JanSevak remains free. Badge abuse is partially addressed through submission limits and duplicate detection. |
| 9 Authentication and OTP, 15 JWT, 18 predictable tokens, 22 session management, 23 OAuth/SSO | server/auth.js lines 18-98, server/otp.js and server/authState.js. Local tests cover authentication decisions, grant binding, expiry, replay and logout. Firebase verification was simulated. Real token verification, recovery, provider redirects and provider-side limits remain unverified. |
| 10 Prompt injection, 26 WebSocket hijacking, 27 server-side template injection | No corresponding application AI, application WebSocket or server template feature identified. Development tooling is outside production scope. |
| 11 XSS, 12 malicious upload | React text rendering, hosting headers and server/reportImages.js. Tests exercise invalid files, WebP re-encoding, metadata removal, cleanup and photo authorization. Browser checks did not exhaustively test rendering or hosted policy enforcement. |
| 14 SQL/NoSQL injection, 24 prototype pollution, 25 regular expression DoS | Scalar allowlists, validated identifiers and escaped search in server/access.js and server/pagination.js. Nested inputs tested. No SQL layer identified. No exhaustive dependency or runtime proof. |
| 16 rate limits and DoS, 28 dependencies, 30 security misconfiguration | Shared counters, upload limits, dependency checks and production startup safeguards. No load testing. Provider settings, proxy topology, TLS termination, backups and storage permissions remain unverified. |
| 19 CSRF, 20 CORS, 21 SSRF | Explicit authorization headers and origin checks in src/api.js and server/security.js lines 43-76. Geocoding uses a fixed browser destination. No general server URL fetch feature identified. Hosted origins and redirects remain unverified. |

## Changes in this round

- Both package manifests and lockfiles, .github/workflows/authorization.yml and dependencies.yml.
- Server files access.js, app.js, audit.js, auth.js, authState.js, pagination.js, prepare-db.mjs, readiness.js, reportImages.js, reset-admin.mjs, security.js and server.js. Models Admin, GoogleAdmin, Issue and Review. Routes admins, Issues and reviews.
- Browser files src/useAdminPage.js, Pages/AdminDashboard.jsx, ReportIssue.jsx, Reviews.jsx and components/AdminList.jsx, ReportForm.jsx and SuperAdmin.jsx under src. Build settings in vite.config.js and tools/client-config.mjs.
- Server tests for access, admin, issues, MongoDB and hardening. Credential tools and tests in tools/check-secrets.mjs and tools/secrets.test.mjs. Updated ACCESS_CONTROL.md, AUTHENTICATION.md and PRODUCTION.md.

## Local verification and release conditions

Four credential and configuration tests passed. ESLint, Vite production build, credential scans and git diff --check passed. The bundle scan covered 26 files. A placeholder authenticator URL initially triggered the scanner. A regression test now distinguishes it from a populated setup link.

Five temporary headless Chrome scenarios passed with simulated Firebase and API responses. They covered guest and resident dashboard and report routes, admin pagination and search, and elevated access followed by locking. These were local smoke checks. The retained automated suites and CI configuration are in the project.

Follow [Production rollout](PRODUCTION.md) and [Authentication](AUTHENTICATION.md) before release. Verify staging with real Redis and Firebase, provision private storage and indexes, and confirm a zero legacy record count and exact database permissions. Deploy the dashboard and API together after approval because the list response format changed. Review the older repository separately. No live rollout is authorized.

### Server suite result

All 46 server tests passed in the final run with zero failures and zero skips. The run used a disposable MongoDB 7.0.24 on loopback and a Python fakeredis TCP simulator. The first run passed 45 tests and timed out on the cold simulator. The cache suite passed separately and the full rerun passed after warming the simulator, with application timeouts unchanged. No production database, provider account or real Redis service was used for these tests. CI is configured to run against MongoDB and Redis services. Remote CI was not run.
