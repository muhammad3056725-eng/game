#!/usr/bin/env bash
# Manual WebView APK build (no Gradle daemon needed): aapt2 + javac + d8 + zipalign + apksigner.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SDK="${ANDROID_HOME:-$HOME/workspace/tools/android/sdk}"
BT="$SDK/build-tools/35.0.0"
JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/android/jdk}"
export PATH="$JAVA_HOME/bin:$PATH"
WORK="$ROOT/android-webview/build"
rm -rf "$WORK"; mkdir -p "$WORK/assets/www" "$WORK/gen" "$WORK/classes" "$WORK/dex"
cp -r "$ROOT/dist/." "$WORK/assets/www/"
"$BT/aapt2" compile --dir "$ROOT/android-webview/res" -o "$WORK/res.zip"
"$BT/aapt2" link -o "$WORK/unsigned.apk" -I "$SDK/platforms/android-35/android.jar" \
  --manifest "$ROOT/android-webview/AndroidManifest.xml" -A "$WORK/assets" \
  --java "$WORK/gen" "$WORK/res.zip" --min-sdk-version 26 --target-sdk-version 35 \
  --version-code 6 --version-name 2.3.0
javac -source 17 -target 17 -cp "$SDK/platforms/android-35/android.jar" -d "$WORK/classes" \
  $(find "$ROOT/android-webview/src" "$WORK/gen" -name '*.java')
"$BT/d8" --lib "$SDK/platforms/android-35/android.jar" --min-api 26 --output "$WORK/dex" \
  $(find "$WORK/classes" -name '*.class')
(cd "$WORK/dex" && zip -q "$WORK/unsigned.apk" classes.dex)
"$BT/zipalign" -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"
KEY="$ROOT/android-webview/debug.keystore"
if [ ! -f "$KEY" ]; then
  keytool -genkeypair -keystore "$KEY" -alias apex -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass apex123 -keypass apex123 -dname "CN=ProjectApex, O=Moonforge, C=PK"
fi
mkdir -p "$ROOT/release"
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:apex123 --key-pass pass:apex123 \
  --out "$ROOT/release/APEX.apk" "$WORK/aligned.apk"
"$BT/apksigner" verify --verbose "$ROOT/release/APEX.apk" | head -5
ls -lh "$ROOT/release/APEX.apk"
