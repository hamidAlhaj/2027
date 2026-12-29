# 2027 Planner

A private, multi-user productivity planner for 2027. It combines goals and
milestones, tasks and subtasks, recurring tasks, schedules and a calendar, time
tracking, and per-account settings in one workspace.

The product has three parts that share one secure API and one data model:

| Folder | What it is | Stack |
| --- | --- | --- |
| `backend/` | REST API | NestJS 11, Prisma 6, PostgreSQL, Swagger |
| `frontend/` | Responsive web app | React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, React Router |
| `mobile/` | Native iOS/Android app | React Native, Expo SDK 58, Expo Router, TypeScript, TanStack Query, Axios, Expo SecureStore |

Every account has an isolated workspace. Data created on the website is
immediately visible in the mobile app (and vice versa) because both clients use
the same authenticated API.

---

## Prerequisites

- Node.js 20+ (verified with Node 24) and npm
- PostgreSQL 16 (the included `docker-compose.yml` starts one with `planner_2027`)
- For mobile builds: an Expo account and EAS CLI (`npx eas-cli@latest ...`);
  iOS store builds also require an Apple Developer Program membership
- Optional: Android Studio / Xcode for local native builds

---

## 1. Backend (API)

```bash
cd backend
npm install
cp .env.example .env
# edit .env: DATABASE_URL, JWT_ACCESS_SECRET, CORS_ORIGINS, ...
npx prisma migrate deploy   # additive migrations only
npm run start:dev           # http://localhost:3000/api, Swagger at /docs
```

Start PostgreSQL first if needed from the repository root:

```bash
docker compose up -d
```

### Environment variables (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `PORT` | API port (default `3000`) |
| `NODE_ENV` | `development`, `test`, or `production` |
| `CORS_ORIGINS` | Comma-separated allowed web origins (credentials enabled). Required in production. |
| `JWT_ACCESS_SECRET` | Long random secret for signing access tokens. **Required in production.** |
| `JWT_ACCESS_TTL_SECONDS` | Access token lifetime (default `900` = 15 minutes) |
| `REFRESH_TOKEN_TTL_DAYS` | Refresh session lifetime (default `30` days) |
| `REFRESH_COOKIE_SAME_SITE` | Optional override: `lax`, `strict`, or `none`. Defaults to `lax` in development and `none` (with `Secure`) in production. |
| `SWAGGER_ENABLED` | Enable Swagger UI (`true` by default in development) |
| `OWNER_EMAIL`, `OWNER_PASSWORD` | Only used for the one-time existing-data bootstrap command below |

### Authentication summary

- **Registration / login:** `POST /api/auth/register`, `POST /api/auth/login`
  with normalized email (trimmed, lowercased), email format and password
  validation (8–128 characters), generic login failure messages, and per-route
  throttling.
- **Password storage:** Node `crypto.scrypt` with a random salt and
  timing-safe verification. Passwords are never stored or logged in plain text.
- **Access tokens:** short-lived JWTs sent as `Authorization: Bearer <token>`.
- **Refresh sessions:** opaque random refresh tokens stored in the database
  only as SHA-256 hashes. Tokens rotate on every refresh; reusing an already
  rotated token revokes all active refresh tokens for that user.
- **Web clients:** refresh token is delivered in an `HttpOnly` cookie scoped to
  `/api/auth` (`SameSite=Lax` in development; `SameSite=None; Secure` by default
  in production for cross-site hosting, overridable). The access token lives
  only in memory in the browser.
- **Mobile clients:** send `X-Client-Platform: mobile` (and the stored refresh
  token in the request body on refresh/logout). The app keeps the refresh token
  in Expo SecureStore and the access token in memory. Concurrent 401s share a
  single refresh request so rotating tokens are never replayed.
- **Protected API:** a global JWT guard protects every route except
  `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`,
  `POST /api/auth/logout`, and `GET /api/health`.
- **Other endpoints:** `GET /api/auth/me` returns the current user;
  `POST /api/auth/logout` revokes the session and clears the cookie.

### Data isolation

Goals, milestones, tasks (including subtasks), time entries, schedules,
recurring tasks, and settings all carry an owning `userId`. Every controller
reads the authenticated user from the verified JWT (`@CurrentUser()`); user
IDs in request bodies or query strings are never trusted. Every read, write,
update, delete, and relation check (for example, attaching a task to a goal or
milestone, or logging time against a task) filters by that authenticated
`userId`, so cross-account access returns `404`. The database enforces one
active timer **per user** with a partial unique index on `("userId") WHERE
"endAt" IS NULL`. Calendar, dashboard, and timeline aggregations are also
scoped to the authenticated user.

### Existing data migration and owner bootstrap

Migration `20261229200000_add_auth_and_user_ownership` is additive and
preserves every existing row:

1. Creates `User` and `RefreshToken` tables.
2. Inserts a disabled placeholder user `legacy-owner`
   (`legacy-owner@bootstrap.invalid`, unusable password hash). It can never log
   in.
3. Adds a nullable `userId` column to `Goal`, `Milestone`, `RecurringTask`,
   `Task`, `TimeEntry`, `Schedule`, and `Setting`, backfills all existing rows
   to `legacy-owner`, then sets the columns `NOT NULL` with foreign keys and
   indexes.
4. Replaces the global single-active-timer unique index with the per-user
   partial unique index.
5. Drops the shared `"default"` default on `Setting.id` so each user's setting
   row gets its own ID (the existing row is preserved).

After deploying the migration, assign pre-authentication data to the real
owner account with the idempotent bootstrap command:

```bash
cd backend
# Back up the database first (recommended): pg_dump ...
npx prisma migrate deploy

# PowerShell example — set only for this command, then clear the variables:
$env:OWNER_EMAIL="you@example.com"
$env:OWNER_PASSWORD="a-strong-password-at-least-8-chars"
npm run db:bootstrap-owner
Remove-Item Env:OWNER_EMAIL, Env:OWNER_PASSWORD
```

The command creates the owner account if needed, reassigns every legacy row to
it inside one transaction, and removes the disabled placeholder. If an account
with that email already exists, its password and existing records are left
untouched and legacy rows are merged into it. If both the owner and legacy
placeholder have an active timer, the legacy timer is closed so the per-user
constraint holds. Running the command again is safe and changes nothing.
**Never commit `OWNER_EMAIL`, `OWNER_PASSWORD`, `.env` files, or tokens to source
control.** New users register normally through `/register` or the mobile app.

`npm run db:seed` ensures every real (non-placeholder) user has a settings row;
it is optional because settings are created on demand.

### Backend tests

```bash
cd backend
npm test -- --runInBand
npm run build
```

Tests use an isolated `<database>_test` database derived from `DATABASE_URL`
(auto-created and migrated by `test/global-setup.js`); they never reset or
modify the primary database. Throttling is skipped under `NODE_ENV=test`
unless `TEST_THROTTLE=true`.

---

## 2. Web app

```bash
cd frontend
npm install
cp .env.example .env
npm run dev          # http://localhost:5173
```

`frontend/.env`:

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | API base URL including `/api` (default `http://localhost:3000/api`) |
| `VITE_ANDROID_APK_URL` | Optional public HTTPS URL ending in `.apk` for the Android download section |
| `VITE_IOS_APP_URL` | Optional App Store URL on `apps.apple.com` or `itunes.apple.com` |

### Web changes

- The logo from the supplied artwork is used in the sidebar, the mobile
  header, the auth screens, the landing page, and as favicon/apple-touch-icon
  (`frontend/public/logo-icon.png`, `favicon.png`, `apple-touch-icon.png`).
- `/` shows a public landing page (features, auth calls to action, conditional
  mobile app download section) for visitors, and the dashboard for signed-in
  users.
- `/login` and `/register` provide validated forms, password visibility
  toggles, inline and server error states, and redirect back to the originally
  requested protected page. Signed-in users visiting them are redirected to the
  dashboard.
- All existing planner routes (`/goals`, `/goals/:id`, `/tasks`, `/calendar`,
  `/time-tracking`, `/recurring-tasks`, `/roadmap`, `/settings`) keep their
  existing design and behavior but now require authentication; unauthenticated
  visits redirect to `/login` and return after signing in.
- Axios sends cookies (`withCredentials`), attaches the in-memory access token,
  retries one time after a single-flight refresh on `401`, and clears the React
  Query cache and session state on logout or refresh failure.
- The sidebar and mobile drawer have an account menu showing the signed-in
  email with Settings and Sign out actions.

```bash
cd frontend
npm run lint
npm run build
npm test
```

### Mobile downloads on the website

The landing page renders the mobile app section only when at least one valid
download URL is configured at build time; unavailable options are hidden
entirely (no placeholder or fake links):

- Android is shown only when `VITE_ANDROID_APK_URL` is a valid `https://` URL
  whose path ends in `.apk` (`http://localhost` is accepted for local
  development only).
- iOS is shown only when `VITE_IOS_APP_URL` is a valid `https://` URL on
  `apps.apple.com` or `itunes.apple.com`, and should only be configured once
  the app is publicly available on the App Store.

To enable a button after a real build/release exists, set the variable(s) in
the frontend hosting environment (or `.env.production`) and rebuild the site.
Do not hardcode temporary links.

---

## 3. Mobile app (`mobile/`)

The `mobile/` project is an independent React Native app built with Expo,
TypeScript, and Expo Router. It does not reuse web components and talks to the
same backend API with no mock data.

```bash
cd mobile
npm install
cp .env.example .env    # set EXPO_PUBLIC_API_URL for your device/backend
npm run start           # scan the QR code with Expo Go / dev build
npm run android         # Android emulator/device
npm run ios             # iOS simulator (macOS)
npm run typecheck       # tsc --noEmit
```

`EXPO_PUBLIC_API_URL` must include `/api`:

- Android emulator: `http://10.0.2.2:3000/api` (built-in fallback)
- iOS simulator: `http://localhost:3000/api` (built-in fallback)
- Physical device: your computer's LAN IP, e.g. `http://192.168.1.50:3000/api`,
  or a deployed HTTPS API URL. Production builds should use HTTPS.

### Structure and screens

```
mobile/
  app.json, eas.json, tsconfig.json, .env.example
  assets/                    icon, adaptive icon, splash icon, favicon (from supplied logo)
  src/
    app/
      _layout.tsx            providers, auth bootstrap, splash screen, auth routing
      (auth)/login.tsx       sign in
      (auth)/register.tsx    create account
      (app)/_layout.tsx      auth guard, server theme sync, stack
      (app)/(tabs)/          bottom tabs: Dashboard, Goals, Tasks, Calendar, Time
      (app)/goals/[id].tsx   goal detail: progress, milestones, goal tasks, delete
      (app)/goal-form.tsx    create/edit goal
      (app)/tasks/[id].tsx   task detail: status update, subtasks, time entries, delete
      (app)/task-form.tsx    create/edit task and subtasks
      (app)/settings.tsx     account, light/dark theme, sign out, about
    components/              native UI primitives and layout
    features/auth/           auth context/provider
    services/api/            axios client with secure token refresh + API modules
    theme/                   light/dark palettes and theme provider
    types/                   shared API types
```

Implemented behavior:

- Login and registration with validation, error banners, loading states, and
  persistent sessions restored from Expo SecureStore on launch.
- Dashboard with overview stats, upcoming tasks/milestones, task status
  breakdown, and live time tracking summary.
- Goals list/detail with create/edit/delete, milestone toggling and creation,
  tracked-time progress, and linked tasks.
- Tasks list with status filters, detail view with quick status changes,
  subtasks, linked goal/milestone/parent, tracked time, and create/edit/delete.
- Calendar month grid with event dots, day agenda for schedules/tasks/milestones,
  navigation to task/goal details, and schedule creation.
- Time tracking with start/stop timer (one active timer per user), live elapsed
  time, manual entries, edit/delete, and totals.
- Settings with account info, sign out, and Light/Dark theme persisted through
  `PATCH /api/settings` and synced from the server on launch.
- TanStack Query cache invalidation keeps goals, tasks, calendar, dashboard,
  and time totals in sync after mutations; Axios refreshes expired access
  tokens automatically with a single-flight rotating refresh token.

### EAS configuration and Android builds

`mobile/eas.json` defines three profiles:

| Profile | Purpose | Android output |
| --- | --- | --- |
| `development` | Development client (`developmentClient: true`, internal distribution) | APK dev client |
| `preview` | Internal testing / direct download (`distribution: internal`) | **APK** (`buildType: apk`) |
| `production` | Store release (`autoIncrement: true`) | **AAB** (`buildType: app-bundle`) |

`mobile/app.json` sets the Expo project metadata, bundle identifiers
(`com.planner2027.app`), icons/splash, and plugins (`expo-router`,
`expo-splash-screen`, `expo-secure-store`). The EAS project ID is intentionally
not hardcoded; link it once with your own Expo account:

```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init        # links the project and writes extra.eas.projectId
```

Then build from your machine (no local Android/iOS toolchain required for EAS
cloud builds; Android builds also work from Windows):

```bash
# Android APK for direct distribution / testing
npx eas-cli@latest build --platform android --profile preview

# Android App Bundle (AAB) for Google Play
npx eas-cli@latest build --platform android --profile production

# Optional: submit the production build to Google Play (requires Play Console
# setup and a Google Service Account key configured for EAS Submit)
npx eas-cli@latest submit --platform android --profile production
```

After an APK build completes, host the APK at a stable public HTTPS URL (for
example a release asset on your own infrastructure) and set
`VITE_ANDROID_APK_URL` to that `.apk` URL before rebuilding the website. EAS
build artifacts are private by default; do not use an unverified or temporary
link. The website hides the Android button until a valid URL is configured.

### iOS build instructions

iOS builds can be produced with EAS cloud build from any OS (signing
credentials are managed by EAS), or locally on macOS with Xcode.

```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init

# Production build for the App Store (bundle id com.planner2027.app)
npx eas-cli@latest build --platform ios --profile production

# Submit to App Store Connect (requires an Apple Developer Program membership,
# an App Store Connect app record, and EAS Submit credentials)
npx eas-cli@latest submit --platform ios --profile production
```

Local alternative on macOS (after `npx expo prebuild --platform ios` or with
Xcode installed): `npx expo run:ios`, archive in Xcode, and upload to App Store
Connect/TestFlight. The iOS app is not yet published; the website shows the App
Store button only after you create the public App Store listing and set
`VITE_IOS_APP_URL` to its real `https://apps.apple.com/...` URL.

### Mobile verification without a device

```bash
cd mobile
npm run typecheck
npm run export:android    # bundles the app with Metro to verify imports/routes
```

---

## Verification summary

| Check | Command | Result |
| --- | --- | --- |
| Backend build | `cd backend && npm run build` | passes |
| Backend tests | `cd backend && npm test -- --runInBand` | 7 suites / 28 tests pass |
| Frontend lint | `cd frontend && npm run lint` | passes |
| Frontend build | `cd frontend && npm run build` | passes |
| Frontend tests | `cd frontend && npm test` | 2 files / 11 tests pass |
| Mobile typecheck | `cd mobile && npm run typecheck` | passes |
| Mobile bundle | `cd mobile && npm run export:android` | Android bundle exports successfully |

Backend integration tests cover web cookie sessions, hashed passwords, refresh
rotation and reuse detection, mobile refresh tokens in the body, cross-user
isolation for every resource type (including subtasks, settings and per-user
active timers), legacy owner bootstrap/merge behavior, goals/dashboard/time
tracking, tasks, calendar/recurring tasks.

### Current limitations and notes

- The mobile app has been typechecked and Metro-bundled; no Android/iOS
  simulator, physical device, EAS build, store submission, or App Store/Play
  publication was performed in this environment.
- No download URLs are configured in source; both mobile download options stay
  hidden on the public landing page until real URLs are provided via
  environment variables.
- Existing pre-authentication data remains attached to the disabled placeholder
  until an operator runs `npm run db:bootstrap-owner` with real owner
  credentials. Back up the database before running production migrations.
- Email verification and password reset flows are not part of this iteration.
- Auth throttling is in-memory per backend instance; use a shared store (for
  example Redis) when running multiple production instances behind a load
  balancer.
