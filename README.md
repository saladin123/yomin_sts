# Yomin STS Vending System (Vercel + Neon)

Prepaid electricity vending back office: meter / customer / price / district / station / account
libraries, a vending screen that issues a token, and a sales report. Runs as a static website plus a
single serverless API on Vercel, with an optional Android wrapper via Capacitor.

## Project layout

```
api/[...path].js        the whole backend: one serverless function serving every /api/* route
lib/sts.js              token generator (DEMO - replace with a certified STS engine)
lib/pricing.js          money/kWh/VAT calculation
lib/validate.js         shared input validation
public/                 website (static, one HTML file per page)
  index.html              login
  topup.html              Top-up Center (vending: Money / Unit, selling card)
  meters.html prices.html customers.html districts.html stations.html accounts.html
                          Library Center, one page per library
  reports.html            sales report
  guide.html              how to use it and how to install it
  advanced.html           system status
  password.html           change password
  assets/app.js           shared code (API calls, layout, tables, dialogs, CSV)
  assets/style.css        shared styles
  assets/config.js        API address (only needed for the Android app)
scripts/dev.js          local development server (static + API, no extra dependencies)
test/                   unit tests (node:test, no dependencies)
vercel.json             output directory + security headers
```

All pages share the same shell. Every page except `index.html` sends you back to the login screen when
there is no session.

## Desktop and phone

The look follows the reference vending system: icon toolbar across the top, navigation rail on the
left, tab strip, data grid and a pager footer. Icons are inline SVG, so nothing depends on an emoji
font or an icon download.

The same pages adapt to the screen; there is no second build to keep in sync.

| | Desktop (861px and wider) | Phone (860px and narrower) |
|---|---|---|
| Top bar | icons with labels, user and logout | icons only, user hidden |
| Navigation rail | always visible on the left | slides in from the left with the ☰ button |
| Data list | data grid with sticky header | card list, tap a row for its actions |
| Actions | toolbar across the top | bottom action bar plus an action sheet |
| Dialogs | centred window | full width, scrollable body |

## User guide

`guide.html` is written for operators, not developers: the daily workflow from registering a meter to
handing over the token, the deployment and local-development steps, the Android build, and what demo
tokens mean.

## Local development

```bash
npm install          # once - installs @neondatabase/serverless
cp .env.example .env # then fill DATABASE_URL and AUTH_SECRET
npm run dev          # http://localhost:3000
npm test             # unit tests
npm run check        # syntax check of API and frontend files
```

`.env` is loaded by `scripts/dev.js`; nothing else is needed. The local server forwards `/api/*` to
the same handler Vercel runs, so behaviour matches production.

## Deploy

1. Push this folder to GitHub with `api`, `public`, `lib`, `package.json` and `vercel.json` at the top
   of the repository (not inside another folder).
2. Create a Neon database (neon.tech, or Vercel > Storage > Neon) and copy the connection string.
3. In Vercel: **Add New > Project**, import the repo, framework preset **Other**, root directory `./`.
   Add the environment variables before deploying (see below).
4. Deploy and open the site. Sign in with company `Yomin`, user `Admin61`, password `ADMIN_PASSWORD`.
   Tables are created on the first request; `ADMIN_PASSWORD` is only read while there are no users.

If you get a 404 the files are probably nested in an extra folder: set
**Settings > General > Root Directory** to that folder, or re-upload with `api` and `public` at the top.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Neon (Postgres) connection string |
| `AUTH_SECRET` | yes | Signs session tokens, 24+ random characters. Changing it signs everybody out |
| `ADMIN_PASSWORD` | first run only | Password of the initial `yomin / admin61` account |
| `CORS_ORIGIN` | no | Exact browser origin allowed to call the API. Defaults to `*` |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## API

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/health` | No auth. Database and token engine status, for uptime checks |
| `POST` | `/api/login` | `{ company, username, password }` → `{ token, user, company }` |
| `GET` | `/api/me` | Current session identity |
| `GET` | `/api/data` | All libraries, their versions, and the latest 500 sales |
| `GET` | `/api/tx?limit=&offset=` | Sales history, max 500 per page |
| `PUT` | `/api/lib` | `{ name, rows, ver }` replaces one library |
| `POST` | `/api/vend` | `{ accountId, mode, value, requestId }` → token and receipt |
| `POST` | `/api/password` | `{ oldPassword, newPassword }` → `{ ok, token }` |

Everything except `/api/health` and `/api/login` needs `Authorization: Bearer <token>`.

### Behaviour worth knowing

- **Sessions** last 12 hours. Changing a password bumps the user's token version, so every other
  device is signed out and the current browser receives a fresh token.
- **Login throttling**: 10 failed attempts per IP per 10 minutes, cleared on a successful login.
- **Idempotent vending**: the browser sends a `requestId` per sale. Repeating the same request returns
  the original token instead of charging twice, so a retry after a timeout is safe.
- **Conflict-safe libraries**: `PUT /api/lib` sends the library name and the version the page loaded. A mismatch
  returns `409` with the current rows instead of silently overwriting another user's changes.
- **VAT**: prices are VAT inclusive. The customer pays `amount`; `vat` is the portion included in it
  and `net` is the amount before VAT (`net + vat = amount`).
- **Price fallback**: a missing or non-positive price row falls back to 0.5 per kWh, and an invalid
  percentage to 0.

## Library pages

Each library page supports search, paging, add/edit/remove, remove all, **Export CSV** and
**Import CSV**. Import matches rows by the first column (the Id), skips duplicates, and reports how
many rows were added, skipped or invalid. CSV files open directly in Excel.

The guide page in the app covers the whole workflow end to end; this file only documents the code.

## Android app

Needs Node.js, Android Studio and Java 17.

1. Edit `public/assets/config.js`: `window.API_BASE = "https://your-project.vercel.app";`
2. `npm install`, then `npm run android:add` (first time), `npm run android:sync`, `npm run android:open`.
3. Android Studio: **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

Optional: set `CORS_ORIGIN` to your exact web origin to stop other sites from calling the API.

## Real STS tokens

`lib/sts.js` creates **demo** tokens (random digits) that will **not** work in real meters. The UI and
`/api/health` both report the active engine, and the system page shows a warning while it is in demo mode.

Real tokens (IEC 62055-41) need an STS-certified token engine and your vending/decoder keys, kept in
an HSM or certified key management system - never in this repository. Replace `generateToken()` with
a call to that engine and keep the return shape `{ token: "1234 5678 ...", demo: false }`; nothing
else has to change.

## Tests

```bash
npm test
```

Covers input validation, pricing/VAT maths and token formatting. The suite uses the built-in
`node:test` runner, so it needs no dependencies and no database.

Against a deployment, run the end-to-end smoke test - it checks health, login, session enforcement, a
library save round trip, conflict detection and vending:

``bash
STS_PASSWORD=your-admin-password npm run smoke -- https://your-project.vercel.app
``





## Offline demo for customers

`npm run offline` builds a self-contained folder at `offline/` - copy it to a USB stick or a
shared drive and the customer double-clicks `index.html`. No server, no internet, no database:
a small shim answers the API from the browser's own storage.

- Sign in with company `yomin`, user `admin61`, password `admin`.
- Everything is stored in that browser only; nothing is uploaded.
- Tokens are demo tokens, exactly like the hosted build until a certified engine is connected.
- To reset the demo, clear `yomin-sts-offline-v1` from the browser's local storage.
