# FLOW-TIME

A minimalist retro-arcade focus timer. Hit **LOCK IN**, everything disappears except a running `HH:MM:SS` timer, and you stay until you decide (and confirm) you're done.

## Stack
Dependency-free static frontend (HTML, CSS, ES modules, service worker) plus an optional small Node server (`web-push` is its only dependency) for real daily push notifications.

```
index.html, css/styles.css     UI and retro design system
js/app.js                      UI wiring (views, focus mode, dialog, settings)
js/timer.js                    timestamp-based session timer + persistence
js/settings.js                 persisted settings (localStorage)
js/quotes.js                   quote collection + no-repeat picker
js/reminders.js                Notification / Push API client logic
sw.js                          service worker: offline cache, push, notification click
server/                        optional push backend (API, JSON store, scheduler)
```

## Run
```bash
npm install
npm start            # http://localhost:3000
```
The frontend also works from any static host (`python3 -m http.server`); push then falls back to in-page reminders (see below). Service workers and notifications need HTTPS or `localhost`.

## Quotes
`js/quotes.js` marks each quote `verified` (shown with author and source; translations are labelled) or `original` (written for FLOW-TIME, shown as `— FLOW-TIME · ORIGINAL`, never attributed to a historical figure). Add only quotes you can source. Quotes don't repeat within a browser session until all have been shown.

## Daily reminders — how they really work
| Mode | When | Works with the app closed? |
|---|---|---|
| **Push** | Server running with VAPID keys | **Yes** |
| **Local fallback** | No server / push unavailable | **No** — only fires while a FLOW-TIME tab is open |

The settings screen states which mode is active. Browser-only timers can't deliver notifications once the browser is closed, so don't rely on the fallback.

### Quick local setup
```bash
npm install
npm run setup   # creates .env with fresh VAPID keys (git-ignored)
npm start       # should print: push enabled
```
The server loads `.env` automatically on every platform, including Windows.

### Push server setup (manual / production)
1. `npm install`
2. Generate VAPID keys: `npm run vapid`
3. Set environment variables:

| Variable | Required | Meaning |
|---|---|---|
| `VAPID_PUBLIC_KEY` | yes | public key from step 2 |
| `VAPID_PRIVATE_KEY` | yes | private key (keep secret) |
| `VAPID_SUBJECT` | yes | `mailto:you@example.com` or an https URL |
| `PORT` | no | default `3000` |
| `DATA_FILE` | no | subscription store, default `server/data/subscriptions.json` |

4. `npm start`, and serve over **HTTPS** in production (reverse proxy such as Caddy/nginx, or any Node host).

The server stores each subscription with the user's reminder time and IANA timezone (taken from the browser), and a scheduler checks every 30s, sending a push when the subscriber's local time reaches their reminder time (once per day; skipped if more than 10 minutes late, e.g. after downtime). Expired subscriptions (404/410) are removed automatically. Turning reminders off unsubscribes in the browser and deletes the record on the server; changing the time updates it.

Notes: the JSON-file store suits a single instance; use a database if you scale out. Persistent disk is needed so subscriptions survive restarts. Keep `VAPID_PRIVATE_KEY` stable — changing it invalidates existing subscriptions. iOS requires the app to be added to the Home Screen (iOS 16.4+) for web push.

## Persistence
`localStorage`: `flowtime:settings` (quotes on/off, reminder on/off, time) and `flowtime:session` (active session start timestamp, so reload doesn't reset the timer).

## Hosting on GitHub Pages (frontend only)
`.github/workflows/pages.yml` publishes the static app to `https://<user>.github.io/flow-time/` on every push to `main` (and to the `claude/amazing-fermi-6hifyz` branch, which is currently this repo's default branch).

1. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions** (one-time).
2. Watch the **Actions** tab; the site URL appears on the deploy job and under Settings → Pages.

Limits: Pages is static hosting, so there is no push server. The timer, quotes and settings work anywhere, but daily reminders use the in-page fallback and only fire while FLOW-TIME is open in a tab. For reminders with the browser closed, deploy the Node server (see above) to an always-on host. Free GitHub Pages requires a public repository.
