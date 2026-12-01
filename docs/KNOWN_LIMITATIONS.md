# Known limitations

This is a **presentation-ready demonstration build with production-oriented architecture**. It is **not certified for national election deployment**.

## Data
- **All election data is simulated** and clearly labelled. No real candidates, official results, or authorized datasets. Demo geography labelled; **no invented official administrative boundaries**. Connect authoritative boundary datasets before production.
- **No official integrations** are fabricated. Email/SMS/webhook/official-result feeds are integration-ready, not connected. Push provider config required.
- **Monitored ≠ official.** Publication does not imply official electoral declaration. **Unreported polling units are not counted as zero.**

## Platform verification in this environment
- Web production build (`next build`) and backend + DB migrations + seed + tests verified.
- Expo `prebuild` generates native `android/` + `ios/`. **Android APK/AAB production requires JDK17 + Android SDK + signing (+ Play); iOS binary requires macOS + Xcode + Apple Developer. No app-store submissions.** Claims of produced binaries are NOT made unless a build actually succeeds here. See docs.
- **No independent security audit / no certification.** No claim of production readiness.
- Background mobile synchronization is **best-effort subject to OS limits**; **no uninterrupted background synchronization** is promised; foreground sync always available.
- Realtime uses WebSockets + polling fallback; production may use managed realtime. Redis for rate limiting/queues in multi-instance production.
- MFA is supported; production needs a TOTP/WebAuthn provider wired. 
- Charting uses ECharts; MapLibre needs a base-map tile source in production; currently boundary/point overlay on plain background.
- Local evidence storage adapter for dev; production uses private S3-compatible storage with presigned URLs; malware scanning hook (`scanStatus`) not externally connected.
