# Android Build Guide (Capacitor)

Project Apex requires **Node `^20.19.0 || >=22.12.0`** (for Vite 8 / Rolldown), **Android Studio**, and **JDK 17+**.
Never commit signing keys (`.jks`, `.keystore`), passwords, or `local.properties`.

## 1. Install Capacitor (One-Time Setup)

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Project Apex" "com.projectapex.game" --web-dir dist
npx cap add android
```

Recommended `capacitor.config.ts` settings:
- `webDir: 'dist'` (bundles all assets locally so the game plays offline)
- `android.allowMixedContent: false`
- Lock screen orientation to **landscape** in `android/app/src/main/AndroidManifest.xml`:
  `android:screenOrientation="sensorLandscape"`
- Enable **immersive fullscreen**, **Back button** pause handling, and pause/mute audio on `onPause` / `onResume` inside `MainActivity.java`.

## 2. Build the Web Bundle & Sync

```bash
npm run lint
npm run build
npx cap sync android
```

## 3. Build a Debug APK

```bash
cd android
./gradlew assembleDebug
```
Output: `android/app/build/outputs/apk/debug/app-debug.apk`

## 4. Build a Signed Release APK & AAB

Create a keystore outside the repository (do **not** commit it):
```bash
keytool -genkey -v -keystore ~/keys/project-apex-release.jks \
  -alias project-apex -keyalg RSA -keysize 2048 -validity 10000
```

Configure signing via environment variables or Android Studio **Build → Generate Signed Bundle / APK**, then run:
```bash
cd android
./gradlew assembleRelease   # Signed APK
./gradlew bundleRelease     # Play Store AAB
```

## 5. Device Test Checklist

Always test the **web build** and **APK separately**:
- Startup & staged loading bar (including offline / airplane mode)
- Landscape lock & immersive fullscreen (notch/safe-area insets)
- Back button opens pause menu instead of exiting
- Background/foreground pause & resume (audio stays silent while backgrounded)
- Full race, rewards, garage upgrades, save persisted after force-close & restart
- Performance overlay numbers on both low-end (target ≥30 FPS Low) and mid-range (target 60 FPS Medium) Android devices
