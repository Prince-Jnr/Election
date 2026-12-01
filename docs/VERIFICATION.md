# Verification & honesty

Per build rules, we do not fabricate. Verified in this environment unless stated.

## Verified
- **Monorepo** pnpm; shared packages typecheck.
- **Backend** typecheck; **Drizzle migration** applies to PostgreSQL 18 + PostGIS 3.6; **seed** (37 states/FCT, 8 parties, 5 simulated candidates, 111 polling units, 9 roles + permissions, 9 dev users, simulated results + incident); **health** PostGIS.
- **Auth**: scrypt; JWT; session; refresh rotation; RBAC + geographic scope; audit. (tested)
- **Result flow E2E** (Vitest, real DB): observer `/sync` submit → admin queue → approve → publish → public; **idempotent replay**; versioned history. (8 tests)
- **Domain** unit tests (arithmetic; state machine; no mutation). (9 tests)
- **RBAC + geo** unit tests. (7 tests)
- **Web** `next build` (Next 16, Turbopack) + `tsc`; public portal; admin dark; MapLibre map; verification UI.
- **Mobile** `tsc`; `expo prebuild` → native `android/` + `ios/` (Android `ng.ewn.electionwatch`, iOS `ng.ewn.electionwatch`, Xcode project); Expo SQLite offline; queue; sync; secure store; camera; push config; biometric.

## Build status (this environment)
- **Web production build:** ✅
- **Backend + DB migrate + seed + tests:** ✅
- **Expo prebuild (native Android + iOS projects):** ✅
- **Android APK/AAB binary:** produced ONLY if `./gradlew assembleRelease`/`bundleRelease` succeeds in a proper JDK17+SDK env (see ANDROID_RELEASE.md). **No successful production Android binary is claimed unless verified.**
- **iOS binary:** NOT built here (no macOS/Xcode). iOS project configured; see IOS_RELEASE.md. **No successful iOS build/submission claimed.**
- **App-store submissions:** none. **No external integrations fabricated.** **No independent security audit.**
