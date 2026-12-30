# JanSevak credential review

The local review covered the active application, the older checkout one directory above it, reachable Git objects in both repositories and a fresh frontend build. No confidential credential was identified in the browser bundle or reachable Git history. The database connection string and its password matched only the ignored backend environment file. No production account, hosted logs, database records, remote-only branches or old deployed bundles were inspected.

| Item | Classification and handling |
| --- | --- |
| Firebase Web SDK key and project identifiers | Public browser configuration in `src/Firebase.js`. Check the allowed APIs and quotas in Google Cloud. Keep separate keys for billed services. Test changes with Google and Facebook sign-in and email/password flows. |
| API endpoint | Public. Only `VITE_API_ENDPOINT` is accepted. Use an HTTPS origin ending in `/api`, same-origin `/api`, or HTTP on loopback for development. Never include credentials. |
| MongoDB and Redis URLs | Confidential. Set `MONGO_URI` and optional `REDIS_URL` in the API hosting service's secret settings. Use scoped service accounts and encrypted connections. Keep them out of frontend builds. |
| Firebase Admin credentials | Confidential. Prefer workload identity. If a file is required, mount it outside the checkout and set `GOOGLE_APPLICATION_CREDENTIALS` on the API host. |
| Super Admin | The reset tool now prompts for an existing username. Its previous username remains in local history and is an identifier, not proof of access. The application still supports legacy accounts that upgrade plaintext passwords on successful login. Reset any such account using `node reset-admin.mjs` from `server` in a trusted terminal. This revokes its current elevated session. |

## Prevention

- For local development, use the ignored `server/.env` following the blank `server/.env.example` template. The local launcher also supports the existing parent checkout's backend environment file. Keep only one authoritative local copy.
- Run `npm run check:secrets` before committing. Run `node --test tools/secrets.test.mjs` to verify the scanner. The standard `npm run build` scans the working tree and resulting `dist` directory. Deploy only after the entire command succeeds.
- The GitHub workflow checks tracked files and rebuilds on pushes and pull requests once committed. Enable repository secret scanning and push protection where available. CI runs after submission and cannot undo a disclosure.
- The scanner recognizes common formats and private paths. It does not detect every arbitrary string, encoding or credential in an image. Inspect flagged files locally. Never paste secret values into an issue, build log or chat.
- A new Google key fails review by default. After verifying that a replacement is a restricted Firebase browser key, update the public configuration and its SHA-256 fingerprint in `tools/check-secrets.mjs` together.

## Rotation

If the backend environment file was shared, or an unexpected confidential key is discovered, replace it at the provider. Install the replacement in the API host and local backend, restart, verify connectivity, revoke the old credential and inspect access logs. Revoke immediately if active misuse is suspected. Remove exposed copies and coordinate any Git history cleanup after revocation. Firebase browser key visibility alone does not require rotation.

See [Firebase API key guidance](https://firebase.google.com/docs/projects/api-keys), [Vite environment variables](https://vite.dev/guide/env-and-mode) and [GitHub credential remediation](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
