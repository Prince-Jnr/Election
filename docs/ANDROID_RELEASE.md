# Android release guide

## Requirements
- **JDK 17** (not newer for RN); `JAVA_HOME` set
- **Android SDK**: platform `android-35`, `build-tools;35.0.0`, `platform-tools`; `ANDROID_HOME`
- Gradle (wrapper included `apps/mobile/android/gradlew`); network for dependency downloads
- **Google Play Console** account for distribution; **Upload keystore** for signing

## Build
```bash
cd apps/mobile
pnpm dlx expo prebuild --platform android --clean
export JAVA_HOME=/path/to/jdk17
export ANDROID_HOME=/path/to/Android/sdk
cd android
./gradlew assembleRelease        # app/build/outputs/apk/release/app-release.apk
./gradlew bundleRelease          # app/build/outputs/bundle/release/app-release.aab  (Play)
```

## Signing (release)
Create keystore: `keytool -genkeypair -v -keystore ewn-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`. Configure `android/gradle.properties` `MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_KEY_ALIAS`, `MYAPP_UPLOAD_STORE_PASSWORD`, `MYAPP_UPLOAD_KEY_PASSWORD` and `signingConfigs.release`. **Never commit keystore/secrets.**

## Play Console requirements
App ID `ng.ewn.electionwatch`, versionCode increments, AAB preferred, Play App Signing, permissions justification (camera/location/notifications/storage), privacy policy, data-safety form, target SDK 35. **No fabricated Play submission.**

## EAS cloud alternative
`eas build -p android --profile production`. See docs.
