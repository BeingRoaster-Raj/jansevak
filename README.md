<p align="center">
  <img src="public/janSevak-logo.png" width="88" alt="JanSevak logo">
</p>

# JanSevak

**Report neighbourhood problems and follow them through to completion.**

JanSevak is a free civic reporting app. Residents can describe a problem, attach a photo and track updates in **My Issues**. Administrators review reports and update their status.

[Open JanSevak](https://jansevak-five.vercel.app/) · [Report an issue](https://jansevak-five.vercel.app/report) · [API health](https://jansevak-2.onrender.com/)

## How it works

1. **Choose a category.** Select Garbage, Road, Water, Street Lights, Sewage or Other.
2. **Describe the problem.** Add a title, a description and the location. A photo is optional.
3. **Track the report.** Open **My Issues** to see status changes and unread updates.

**Initiated → In the process → Completed**

Residents can also leave reviews and earn participation badges. JanSevak has no checkout or paid reporting features.

## Access and privacy

| Account | What it can do |
| --- | --- |
| Resident | Submit reports, view personal reports and photos, track updates and manage their own review |
| Admin | Sign in with an approved Google account, review reports and photos, change statuses and moderate reviews |
| Super Admin | Unlock admin account management from the dashboard with an existing Super Admin ID, password and current authenticator code |

The API checks permissions on each protected request. The shared issue feed includes titles, categories and statuses. Keep personal details out of titles. Exact locations, descriptions, photo links and geotags stay out of that feed.

### Photo storage

- Attach one JPEG, PNG or WebP under 5 MB and up to 40 megapixels.
- The server validates and re-encodes the image as WebP, strips embedded metadata and limits the result to 256 KiB. An optional location tag is stored separately.
- New photos live in the same MongoDB document as the report. They survive Render restarts and are deleted with the report. Only the owner or an authorized admin can fetch them.
- A soft budget of 300 MiB limits photo storage. When reached, residents can still submit reports without photos. Monitor overall database usage separately. Older file-based photos need migration before their original disk is replaced.

## Run locally

Use Node.js 24 (the version used in CI), npm and an isolated development MongoDB database. Redis is optional. For a separate installation, use your own Firebase project and enable the sign-in providers you intend to offer.

### 1. Install dependencies

```sh
git clone https://github.com/BeingRoaster-Raj/jansevak.git
cd jansevak
npm ci
npm ci --prefix server
```

### 2. Configure the application

Copy [server/.env.example](server/.env.example) to `server/.env` if that file does not already exist. For a local MongoDB instance, set these values in the copy.

| Variable | Local example |
| --- | --- |
| `NODE_ENV` | `development` |
| `MONGO_URI` | `mongodb://127.0.0.1:27017` |
| `MONGO_DB` | `jansevak_dev` |

Use a dedicated development database. The local launcher can fall back to a parent directory's `server/.env` if the project's copy is missing. Check for inherited environment variables before starting.

For a separate Firebase project, update the web configuration in [src/Firebase.js](src/Firebase.js) and the matching project ID in [server/auth.js](server/auth.js). Authorize `localhost` for development. Keep Firebase Admin credentials outside the repository.

### 3. Start the frontend and API together

```sh
npm run dev:local
```

Open [localhost:5180](http://localhost:5180/) or the URL Vite prints. The local launcher sets `VITE_API_ENDPOINT` to `http://127.0.0.1:5182/api`. Check the [local API](http://127.0.0.1:5182/) if requests fail.

To run the services separately, use `npm start --prefix server` and `npm run dev` in separate terminals. Set `VITE_API_ENDPOINT=http://127.0.0.1:5000/api` in the root `.env.local` before starting Vite. Restart Vite after changing this value.

## Error pages and reconnecting

JanSevak shows an animated offline screen, a slow connection notice after eight seconds, and separate pages for missing routes, denied access, unavailable services and unexpected failures. Reduced-motion users see still illustrations.

- Reconnecting refreshes session checks that were interrupted and reloads visible lists. After a temporary service failure, foreground reads can also retry after 5, 15 and 30 seconds. Recovery never replays submissions, password attempts or admin changes.
- Keep the report tab open during an interruption. Text, the selected photo and optional tag stay in memory while the form is mounted. Reloading, navigating away or signing out can discard them. Check **My Issues** before resending an unconfirmed report.
- For offline navigation, first visit a production build online in a browser with service workers enabled. Only the public offline page and its reconnect script are cached. A first visit without any network connection cannot install this fallback.

To test locally, run `npm run build` and `npm run preview`. Open the preview online, switch the browser network to offline, then restore connectivity. Check both an open page and an offline reload. The development server does not register the production worker. Vercel uses the generated `404.html` for unknown URLs.

## Development checks

Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm run test:recovery` | Check failure handling, recovery artwork and offline cache isolation |
| `npm run lint` | Check the code with ESLint |
| `npm test --prefix server` | Run API, authentication, authorization and upload tests |
| `npm run check:secrets` | Scan project files for credentials |
| `npm run build` | Scan source files, build the frontend and scan the generated files |
| `npm run preview` | Preview the built frontend locally |

Set `VITE_API_ENDPOINT` before building. The MongoDB and Redis integration tests require disposable local services configured through `TEST_MONGO_URI` and `TEST_REDIS_URL`. GitHub Actions provides both. Never point tests at production.

## Deployment

| Service | Configuration |
| --- | --- |
| Vercel | Build with `npm run build`, publish `dist` and set the public `VITE_API_ENDPOINT` to the API URL ending in `/api` |
| Render | Use `server` as the root directory, install with `npm ci` and run `npm start` |
| MongoDB Atlas | Store reports, photos, reviews, admin grants and authentication state. Prepare indexes with an operator account and use restricted permissions at runtime |
| Firebase Authentication | Authenticate residents and verify approved Google accounts for admin access |
| Redis (optional) | Cache shared lists. Leave `REDIS_URL` unset to run without Redis |

**Before deploying**, follow the [production checklist](PRODUCTION.md) for database permissions, indexes, HTTPS, allowed origins and Firebase revocation checks. Review proxy settings and the frontend content security policy when changing hosts.

Keep `MONGO_URI`, `SUPER_ADMIN_TOTP_KEYS`, private Firebase credentials and Redis credentials on the backend. Anything exposed through a `VITE_` variable is visible to browsers.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Blank frontend | Confirm `VITE_API_ENDPOINT` is set or use `npm run dev:local`. Rebuild after changing a production frontend variable. |
| Admin dashboard unavailable | Sign in through Google with a verified account that has a current admin grant. |
| Super Admin login rejected | Check the case-sensitive ID and the phone's automatic time setting. Use a fresh six-digit code. Five attempts per account are allowed in a 15-minute window. |
| Older photo unavailable | Check for the original uploaded file or a backup. Persistent storage cannot recreate a missing file. |

## Further reading

- [Authentication and account recovery](AUTHENTICATION.md)
- [Access control](ACCESS_CONTROL.md)
- [Credential handling](CREDENTIALS.md)
- [Redis configuration](server/REDIS.md)
- [Production checklist](PRODUCTION.md)

## Developer

**Raj Anand** · B.Tech student in Electronics and Instrumentation Engineering at the National Institute of Technology Agartala.

[Portfolio](https://beingroaster-raj.github.io/Raj-Profile/) · [GitHub](https://github.com/BeingRoaster-Raj) · [LinkedIn](https://www.linkedin.com/in/raj-anand-19219a2a9/)
