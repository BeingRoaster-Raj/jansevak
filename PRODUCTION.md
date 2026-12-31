# Production rollout

## Findings and deployment blockers

The backend connection configured in the older checkout authenticated as an Atlas administrator and selected the default `test` database. This was a read-only inspection of the connection's own privileges. It does not establish which credential Render uses. The updated production API refuses this broad role. No database records or provider roles were changed.

The source previously allowed every CORS origin and lacked a transport check. Frontend hosting had no explicit response-header policy. The authenticated API serves private report photos stored in MongoDB. No application feature uses Firebase Storage. Hosted domains, proxy topology, bucket IAM and live security rules must be verified separately.

## Database preparation

1. Confirm the actual deployment database before changing settings. Pointing at a new database does not move existing records. Back up data and use a coordinated migration if needed.
2. With a separate migration identity, ensure the collections exist. Preserve the unique index on `admins.username`. Create `authstates` and its TTL index on `expires` with `expireAfterSeconds: 0`. MongoDB's unique `_id` index protects attempt counters. The web process disables automatic schema and index creation.
3. Create a dedicated Atlas custom role limited to the selected database and these exact collection actions. Do not inherit other roles. Restrict its user to this cluster and restrict network access to the API host.

| Collection | Actions |
| --- | --- |
| admins | find, update |
| googleadmins | find, insert, remove |
| issues, reviews | find, insert, update, remove |
| authstates | find, insert, update |

4. Store the new URI in the API secret manager. Set `MONGO_DB` explicitly. Run `npm run check:permissions` from `server` against the intended account. It checks the account's own privileges without reading application data. A missing permission, wildcard, other database, extra action or unavailable privilege report blocks production startup.
5. Verify staging and cut over before retiring the old application credential. Keep a separate operator account for maintenance. MongoDB collection permissions cannot restrict individual fields, so protect the runtime credential and retain the API field allowlists.

## API host

- Follow [authentication setup](AUTHENTICATION.md) first. Set `NODE_ENV=production`, `FIREBASE_CHECK_REVOKED=true`, provision Firebase Admin credentials with only the required authentication lookup permissions, and configure the authenticator keys. Keep all secrets outside the repository. Leave `LOCAL_API`, debug flags, emulator hosts and insecure TLS options unset. Development listens on loopback only.
- Configure `FRONTEND_ORIGINS` as comma-separated HTTPS origins with no paths, trailing slash or wildcard. Include the API origin if serving a same-origin browser client. CORS is not a substitute for token and ownership checks.
- Terminate TLS at a trusted ingress and block direct access to the Node port. Set `TRUSTED_PROXY_CIDRS` to the ingress addresses or narrow networks only. Ensure it overwrites forwarded protocol and client IP headers. The Node listener accepts HTTP from the proxy and requires Express to determine HTTPS. Without trusted ingress, production HTTP requests return 403. Test the health check through the same trusted path. Use an HTTPS redirect for browser pages at the edge and reject insecure API calls.
- Redis is optional. Leave `REDIS_URL` empty to disable it. If enabled use `rediss://`, a separate prefix and ACLs scoped to the application's keys. Disable public access to MongoDB, Redis and the upload directory. Only legacy photos use the filesystem. Import remaining legacy files before replacing their volume.
- Redact authorization headers, cookies, OTPs, login payloads, personal locations and reset URLs in proxy and application monitoring. Never log full exception objects. Rate-limit unauthenticated requests at the edge and check actual proxy behavior before relying on IP limits.

## Frontend and storage

Deploy only `dist` using the Vercel configuration. Update the CSP API origin with any change to `VITE_API_ENDPOINT`. Confirm HTTPS redirection, Firebase popup sign-in, recovery, location lookup, protected photos, and admin access on staging. The policy permits same-site geolocation and inline style attributes used by the UI. It blocks inline scripts and framing.

The supplied `storage.rules` denies Firebase client reads and writes. Confirm the bucket is unused by other applications before publishing this policy. Review all buckets for public IAM grants, public object ACLs, outstanding download tokens, signed URLs and unnecessary service accounts. Firebase rules cannot revoke independent IAM access or already downloaded files. Do not deploy a blanket deny policy over shared storage without checking its consumers.

Run the server tests with a disposable Redis instance, then run the frontend lint and build checks. The local tests simulate the proxy, MongoDB permissions and authentication. They do not demonstrate that these settings are active on the live hosts.

## Required checks before release

Use the nested JanSevak checkout and Node 24. Build the browser and API from the same revision. The dashboard now expects paginated results. Browser builds reject loopback API targets. Use an HTTPS API origin permitted by the hosting policy, or a same-origin /api proxy.

1. Confirm backups and test the migration on a staging copy. From server, use a protected operator environment with an explicit MONGO_DB and TLS MONGO_URI. Run npm run check:admins. This reads only a count and fails if records need attention.
2. After authorization, use node reset-admin.mjs for each existing affected super admin. It changes the password, removes the legacy field and revokes elevation. Other legacy records require separate operator review and an approved migration. Repeat the count until zero. Enroll each super admin in a distinct authenticator and verify the username mapping. Startup checks format and uniqueness, not device possession or complete account coverage.
3. With the migration identity, run npm run prepare:indexes and verify the declared indexes including TTL. It can create missing indexes and does not drop existing ones. Resolve conflicts explicitly. Switch to the dedicated restricted runtime identity and run npm run check:permissions.
4. Test login, logout, role removal, report photos, cache invalidation and rate limits on staging. Verify private photo retrieval after a restart, Atlas storage alerts and backups. Collect moderation events in restricted logs and redact request paths containing email addresses. Review retention. Configure edge limits across instances.
5. Require explicit approval before releasing both services. Preserve a rollback pair compatible with the migrated records. Never restore plaintext passwords or broad database access as a rollback step.

On the free jansevak-2.onrender.com web service, the API trusts one immediate proxy when the Render platform variables identify this host and TRUSTED_PROXY_CIDRS is empty. Explicit ranges override this fallback. Reassess before enabling inbound private traffic or changing ingress. Other hosts require explicit trusted proxies for TLS termination. Startup verifies Firebase lookup access with a random, nonexistent UID. Failure logs identify the stage without credential values.

## Report photos on Atlas Free

New photos are re-encoded as metadata-free WebP up to 256 KiB. The report and binary are written and deleted together in the issues collection. No new credentials, disk or database privileges are needed. Read the bytes only through the authenticated photo route. Exclude photoData and photoSize explicitly from any new aggregation returning reports.

Monitor total cluster usage including indexes and non-photo data. The application stops accepting photos around 300 MiB of photo bytes to leave room within the shared 0.5 GB Atlas Free limit. Concurrent uploads can overlap. This soft budget does not measure other data or guarantee available space. Text-only submissions remain enabled. Keep encrypted backups separately. See [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/).
