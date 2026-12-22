# Marutham FMS — Android app

The Android app is a **Capacitor shell** (`android-app/`) that loads the live
website `https://marutham-fms.vercel.app` in a WebView. Every Vercel deploy
reaches the app instantly; API routes stay on Vercel; the same Supabase project
is used. The web app (`app/`) is not changed by the shell.

```
android-app/
  capacitor.config.ts      server URL (prod or dev), splash, system bars, keyboard
  www/offline.html         shown when the site can't load (retry + auto-retry)
  android/                 native project (open this folder in Android Studio)
    app/src/main/java/com/marutham/fms/
      MainActivity.java          back button, cookie flush
      MaruthamNativePlugin.java  downloads → Downloads/Marutham, open documents, splash hide
      MaruthamChromeClient.java  image inputs offer Camera + Gallery + Files
    app/src/main/assets/marutham-shim.js   routes web downloads / document views to the plugin
  assets/                  icon & splash sources (generated from the web logo)
  scripts/                 asset generation, dev-server sync
.github/workflows/android-debug-apk.yml   builds the debug APK in the cloud
```

## 1. Get the debug APK (no Android Studio needed)

GitHub builds it on every push that changes `android-app/`.

1. Open <https://github.com/yvikykavin-hub/marutham-fms/actions/workflows/android-debug-apk.yml>
   (sign in to GitHub).
2. Click the newest green run → scroll to **Artifacts** → download
   **marutham-fms-debug-apk** (a `.zip`). Unzip it → `app-debug.apk`.
3. To build on demand: same page → **Run workflow** → leave *server_url* empty → **Run workflow**.

## 2. Install it on the phone

**Option A — file share (easiest)**

1. Send `app-debug.apk` to the phone (WhatsApp to yourself, Google Drive, USB copy).
2. Tap it on the phone. Android asks to allow installs from that app
   (Settings → *Install unknown apps* → allow for WhatsApp/Files/Drive) → **Install**.
3. If Play Protect warns about an unknown developer → *More details* → **Install anyway**
   (expected for a debug build that isn't from the Play Store).

**Option B — adb (USB)**

1. Phone: Settings → About phone → tap *Build number* 7 times → back → *Developer options*
   → turn on **USB debugging**. Connect the USB cable and accept the prompt.
2. PC (PowerShell), with Android platform-tools installed:
   ```powershell
   adb devices
   adb install -r "$HOME\Downloads\app-debug.apk"
   ```

The debug APK installs **next to nothing else** — it is a separate app
("Marutham FMS"); the website keeps working as before.

## 2a. Stable debug signing (updates keep your login)

Android only installs an update over an existing app if both are signed with the
**same key**. Every debug APK of this project is now signed with one dedicated
**debug** key (not the future Play Store/release key):

| Where | Keystore |
|---|---|
| This PC | `android-app\keystores\marutham-debug.keystore` (git-ignored — **back it up**, e.g. to your Google Drive) |
| GitHub Actions | restored from the repository secret **`DEBUG_KEYSTORE_BASE64`** |
| Certificate SHA-256 | `b27e8a6e38c466b4edab123f6b925c135985745aa643bc01503872b69c9d5ac1` (the workflow refuses any APK signed with a different key) |

Alias / passwords: `marutham-debug` (the keystore file is what is protected).

**One-time setup of the GitHub secret (≈1 minute):**
1. PowerShell — copy the keystore (as text) to the clipboard:
   ```powershell
   Get-Content C:\Users\Madhumitha\farm-management-system\android-app\keystores\marutham-debug.keystore.base64.txt -Raw | Set-Clipboard
   ```
2. GitHub → <https://github.com/yvikykavin-hub/marutham-fms/settings/secrets/actions> →
   **New repository secret** → Name `DEBUG_KEYSTORE_BASE64` → paste → **Add secret**.
3. <https://github.com/yvikykavin-hub/marutham-fms/actions/workflows/android-debug-apk.yml> →
   **Run workflow** → **Run workflow**. Without the secret the build stops with
   "Missing DEBUG_KEYSTORE_BASE64 secret" instead of producing an APK that wouldn't install.

**One-time on the phone:** the APKs built before this change (v1.0, v1.1) used random
keys, so uninstall "Marutham FMS" **once**, install v1.2, log in. From then on every
new APK installs over the top (*Update*) and keeps your login and settings.

If the keystore is ever lost, a new one means one more uninstall — that's why the backup matters.
Building in Android Studio on this PC uses the same keystore automatically.

## 3. Build it yourself in Android Studio (Windows)

1. Install **Android Studio** (latest stable) from <https://developer.android.com/studio>.
   During setup keep the default *Android SDK*, *SDK Platform* and *Android Virtual Device*.
2. Install Node.js 24+ (already on this PC).
3. PowerShell:
   ```powershell
   cd C:\Users\Madhumitha\farm-management-system\android-app
   npm ci
   npx cap sync android
   npx cap open android      # opens android-app\android in Android Studio
   ```
4. In Android Studio wait for *Gradle sync* to finish (first time downloads ~1 GB),
   accept any SDK licence prompts it shows.
5. Run on a phone: plug it in with USB debugging on → pick it in the device menu → ▶ Run.
   Or build an APK: **Build → Build App Bundle(s) / APK(s) → Build APK(s)** →
   *locate* → `android-app\android\app\build\outputs\apk\debug\app-debug.apk`.

Command-line alternative once the SDK is installed (`ANDROID_HOME` set):
```powershell
cd C:\Users\Madhumitha\farm-management-system\android-app\android
.\gradlew.bat assembleDebug
```

## 4. Local-dev mode (test unreleased web changes on the phone)

Debug builds can load your PC's dev server instead of Vercel.

```powershell
# 1. Start the web app so the phone can reach it (same Wi-Fi)
cd C:\Users\Madhumitha\farm-management-system\app
npm run dev -- -H 0.0.0.0 -p 3000
# 2. Find your PC's LAN IP
ipconfig   # e.g. IPv4 Address 192.168.1.20
# 3. Point the app at it and rebuild/run the debug app
cd ..\android-app
node scripts/dev-sync.mjs http://192.168.1.20:3000
npx cap open android   # ▶ Run
```

Only this mode allows `http://` (cleartext) and Chrome DevTools debugging
(`chrome://inspect` on the PC). To go back to production: `npx cap sync android`
(without `CAP_SERVER_URL`) and rebuild. In GitHub Actions use **Run workflow** with
*server_url* = `http://192.168.1.20:3000`.

Note: Supabase login works against the dev server only if
`http://192.168.1.20:3000/**` is also in Supabase → Authentication → URL Configuration
→ Redirect URLs (only needed for password-reset links).

## 5. Icons and splash

Generated from `app/public/icon-512x512.png`:
```powershell
cd android-app
node scripts/make-asset-sources.mjs
npx capacitor-assets generate --android --iconBackgroundColor "#ffffff" --iconBackgroundColorDark "#ffffff" --splashBackgroundColor "#2D6A4F" --splashBackgroundColorDark "#0f172a"
node scripts/compress-res.mjs
```

## 6. What the shell fixes / known WebView differences

See `docs/FEATURE_PARITY.md` for the full checklist. Phase 1 fixes:

| Web feature | Plain WebView | In the app |
|---|---|---|
| Excel exports, Report PDF | nothing happens | saved to **Downloads/Marutham**, "Saved" toast, opens with your Excel/PDF app |
| Land documents / drawings "View" | nothing happens | opens in the phone's image/PDF viewer |
| Photo inputs (milk card, tractor, documents) | gallery/files only | Camera **or** gallery/files |
| Google Maps / external links | would load inside the app | open in Maps / browser |
| No network at launch | white/Chrome error page | bilingual offline screen, auto-retry |
| Back button | — | back through pages; on Dashboard/Login the app goes to the background |
| Status bar / keyboard / rotation | — | brand-green bars, content never under the bars, forms stay above the keyboard, portrait |

Still pending (later phases): voice input (Phase 2 — WebView has no speech
recognition), push notifications (Phase 3 — WebView has no `Notification` API, so the
web's motor-turn browser notifications don't fire in the app), App Links for
password-reset emails (Phase 5), signed release build (Phase 6).
