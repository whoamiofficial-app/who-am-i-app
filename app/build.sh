#!/bin/bash
set -euo pipefail

SDK=/downloads/sdk
export JAVA_HOME=$(ls -d /downloads/sdk/jdk-17* | head -1)
export PATH="$JAVA_HOME/bin:$PATH"
BT=$SDK/android-14
PLAT=$SDK/android-35/android.jar
APP=/downloads/app
OUT=/downloads/build
NAME="${APP_NAME:-من أكون}"
NAME_EN="${APP_NAME_EN:-who am i}"
TAGLINE="${APP_TAGLINE:-وعي · شفاء · تحرر · اكتشاف الذات}"
EMAIL="${APP_EMAIL:-eskh1321@gmail.com}"
KS_PASS="${KS_PASS:-getfans-app-2026}"
APK_OUT="${APK_OUT:-/downloads/app-release.apk}"

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/obj" "$OUT/dex"

# single place for the app name / contact
python3 - "$NAME" "$NAME_EN" "$TAGLINE" "$EMAIL" <<'PY'
import sys, html
name, name_en, tagline, email = sys.argv[1:5]
open('/downloads/app/res/values/strings.xml','w',encoding='utf-8').write(
 '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="app_name">%s</string>\n</resources>\n' % html.escape(name))
open('/downloads/app/assets/www/brand.js','w',encoding='utf-8').write(
 'window.BRAND = %s;\n' % __import__('json').dumps({"name":name,"nameEn":name_en,"tagline":tagline,"email":email,"version":"1.0"}, ensure_ascii=False, indent=1))
PY

echo "== aapt2 compile"
"$BT/aapt2" compile --dir "$APP/res" -o "$OUT/res.zip"

echo "== aapt2 link"
"$BT/aapt2" link -o "$OUT/unsigned.apk" \
  -I "$PLAT" \
  --manifest "$APP/AndroidManifest.xml" \
  -A "$APP/assets" \
  --java "$OUT/gen" \
  --min-sdk-version 21 --target-sdk-version 34 \
  --version-code 1 --version-name 1.0 \
  "$OUT/res.zip"

echo "== javac"
find "$APP/java" "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$PLAT" -nowarn -d "$OUT/obj" @"$OUT/sources.txt" 2>&1 | grep -v 'bootstrap class path' || true

echo "== d8"
"$BT/d8" --release --lib "$PLAT" --min-api 21 --output "$OUT/dex" $(find "$OUT/obj" -name '*.class' | tr '\n' ' ')

echo "== package dex"
( cd "$OUT/dex" && zip -q -u "$OUT/unsigned.apk" classes.dex )

echo "== zipalign"
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "== keystore"
if [ ! -f "$APP/keystore.jks" ]; then
  keytool -genkeypair -v -keystore "$APP/keystore.jks" -alias app \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -dname "CN=GetFans App, OU=Mobile, O=GetFans, L=Cairo, C=EG" >/dev/null 2>&1
  echo "   created keystore"
fi

echo "== sign"
"$BT/apksigner" sign --ks "$APP/keystore.jks" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --out "$APK_OUT" "$OUT/aligned.apk"

echo "== verify"
"$BT/apksigner" verify --print-certs "$APK_OUT" | head -4
ls -lh "$APK_OUT"
