# Project Apex — build & release

## Web (GitHub Pages /game/)
```bash
npm install
npm run build        # dist/, relative base './' so it works under /game/
```

## Android APK (current, no Gradle/Capacitor needed)
```bash
npm run build
bash scripts/build-apk.sh   # -> release/APEX.apk, signed, offline assets,
                            # landscape immersive, Back = pause
```
Requires the Android SDK/JDK paths in the script (ANDROID_HOME/JAVA_HOME
overridable). The bundled keystore is a **debug** key — fine for testing,
not for Play Store release.

## Signed release APK / AAB (Play Store)
1. Create your own release keystore and keep it + passwords OUT of git:
   `keytool -genkeypair -keystore apex-release.keystore -alias apex -keyalg RSA -keysize 2048 -validity 10000`
2. Capacitor route (config in `capacitor.config.ts`):
   ```bash
   npm i @capacitor/core @capacitor/cli @capacitor/android
   npm run build
   npx cap add android && npx cap sync
   cd android && ./gradlew bundleRelease   # AAB for Play
   ./gradlew assembleRelease               # signed APK (configure signing in android/app/build.gradle via env vars, never commit passwords)
   ```
3. Test the AAB/APK on a real low-end and a mid-range phone separately —
   a working website does not prove the APK works.

## Tests
```bash
npx tsc --noEmit
npx tsx src/physics/gameplay.test.ts
```
