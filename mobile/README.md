# 2027 Planner — Mobile App

Native React Native (Expo SDK 58, TypeScript, Expo Router) client for the 2027
Planner API. It uses the same backend and per-user data as the web app; there is
no mock data or duplicate backend.

See the [root README](../README.md) for full project setup, authentication,
verification, and build instructions. Quick reference:

```bash
npm install
cp .env.example .env       # set EXPO_PUBLIC_API_URL (include /api)
npm run start              # Expo dev server
npm run android            # Android emulator/device
npm run ios                # iOS simulator (macOS)
npm run typecheck
npm run export:android     # bundle check without a device
```

## API URL

- Android emulator fallback: `http://10.0.2.2:3000/api`
- iOS simulator fallback: `http://localhost:3000/api`
- Physical device: use your computer's LAN IP or a deployed HTTPS API URL in
  `EXPO_PUBLIC_API_URL`.

## Features

- Secure login/register with rotating refresh tokens stored in Expo SecureStore
- Dashboard, Goals (list/detail/create/edit/delete + milestones), Tasks
  (list/detail/create/edit/delete + filters + subtasks), Calendar (month grid,
  day agenda, schedule creation), Time Tracking (live timer, manual entries,
  edit/delete, totals), and Settings (account, theme, sign out)
- Light and dark themes persisted per account via `PATCH /api/settings`
- TanStack Query caching/invalidation and Axios access-token refresh

## EAS builds

`eas.json` is configured with `development`, `preview`, and `production`
profiles. Link the app to your Expo account once (the project ID is not
hardcoded):

```bash
npx eas-cli@latest login
npx eas-cli@latest init
```

### Android

```bash
# Direct-download APK (internal distribution)
npx eas-cli@latest build --platform android --profile preview

# Play Store AAB
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest submit --platform android --profile production
```

After a real APK is available at a stable HTTPS URL ending in `.apk`, set
`VITE_ANDROID_APK_URL` in the web frontend deployment environment so the landing
page shows the Android download button.

### iOS

Requires an Apple Developer Program membership for device/store builds.

```bash
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform ios --profile production
```

Local macOS alternative: `npx expo run:ios` (after prebuild) or archive in
Xcode. Set `VITE_IOS_APP_URL` in the web frontend only after the App Store
listing is publicly available (`https://apps.apple.com/...`).

None of these builds or store submissions have been run automatically from this
repository, and no temporary or fake download links are configured.
