# Mobile build guide (Android + iOS)

App: `apps/mobile`. **React Native + Expo SDK 58 + Expo Router + TypeScript.** Separate native Android & iOS builds (not a PWA, not a responsive website). Shared backend `/api/v1`. Set `EXPO_PUBLIC_API_BASE_URL` / `extra.apiBaseUrl`.

## Generate native projects
```bash
cd apps/mobile
pnpm dlx expo prebuild            # creates android/ + ios/ ; clean rebuild: --clean
```
Already generated in repo. iOS `bundleIdentifier` `ng.ewn.electionwatch`; Android `package` `ng.ewn.electionwatch`.

## Local development
```bash
pnpm mobile:start                 # expo start
pnpm mobile:android               # requires Android SDK + JDK17
pnpm mobile:ios                   # requires macOS + Xcode
```
Or cloud: `eas build`. EAS `extra.eas.projectId` in app.json.

## Android release (APK / AAB)
See [ANDROID_RELEASE.md](ANDROID_RELEASE.md). Requires **JDK 17**, **Android SDK** (platform 35, build-tools 35), Gradle, signing keystore.
```bash
cd apps/mobile && pnpm dlx expo prebuild --platform android
cd android && ./gradlew assembleRelease      # APK
# ./gradlew bundleRelease                    # AAB for Play
```
**No Android binary is claimed in this environment unless `assembleRelease`/`bundleRelease` succeeds.** Reproducible instructions provided.

## iOS release
See [IOS_RELEASE.md](IOS_RELEASE.md). Requires **macOS + Xcode + CocoaPods + Apple Developer account**. Simulator + TestFlight/App Store prep. Or EAS cloud (no local Mac needed). **No iOS binary is claimed unless built.**

## Permissions
Camera + photo library requested **only when needed** with clear rationale; location when-in-use; notifications; biometric. iOS plist keys + Android manifest configured in app.json.

## Push
Expo Notifications → FCM (Android) / APNs (iOS). Token registered `POST /api/v1/notifications/devices`. No sensitive content. Background execution limited by OS.

## Offline
See [OFFLINE_ARCHITECTURE.md](OFFLINE_ARCHITECTURE.md).
