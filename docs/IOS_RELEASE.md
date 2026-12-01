# iOS release guide

## Requirements (macOS for local)
- **macOS + Xcode 16+**; **CocoaPods**; Xcode command-line tools; Node + pnpm
- **Apple Developer Program** account; provisioning profiles; **App Store Connect** access; distribution certificate; App ID `ng.ewn.electionwatch`
- No claim of iOS binary without an actual build.

## Build (local macOS)
```bash
cd apps/mobile
pnpm dlx expo prebuild --platform ios --clean
cd ios && pod install
open ElectionWatchNigeria.xcworkspace
```
Xcode → select team → Product → Archive → Distribute. Or `xcodebuild`. `UsesNonExemptEncryption=false` set.

## Simulator
```bash
pnpm mobile:ios                 # or: expo start --ios
# Xcode simulator; no Apple account needed for simulator builds
```

## TestFlight / App Store preparation
Archive → upload to App Store Connect → internal testing → TestFlight external → App Review. Privacy manifest, permission usage strings, encryption declaration, screenshots, metadata. **Background execution limits documented; no uninterrupted background sync promised.** Notifications require APNs key. **No fabricated TestFlight/App Store submission.**

## EAS cloud (no local Mac)
`eas build -p ios --profile production` + `eas submit`. Apple Developer account still required.
