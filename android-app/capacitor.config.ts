import type { CapacitorConfig } from "@capacitor/cli";

// Hybrid shell: the app loads the live Vercel site, so every web deploy
// reaches the app instantly. API routes (login, voice, chat, recovery) keep
// running on Vercel.
//
// Local-dev mode (debug builds only): set CAP_SERVER_URL when syncing, e.g.
//   $env:CAP_SERVER_URL = "http://192.168.1.20:3000"; npm run sync
// That is the only case where cleartext (http) is allowed.
const PRODUCTION_URL = "https://marutham-fms.vercel.app";
const devUrl = process.env.CAP_SERVER_URL?.trim() || "";
const serverUrl = devUrl || PRODUCTION_URL;
const isCleartextDev = serverUrl.startsWith("http://");

const BRAND_GREEN = "#2D6A4F";

const config: CapacitorConfig = {
  appId: "com.marutham.fms",
  appName: "Marutham FMS",
  // Only local fallback pages live here (offline screen). The app itself is remote.
  webDir: "www",
  backgroundColor: "#ffffff",
  server: {
    url: serverUrl,
    androidScheme: "https",
    cleartext: isCleartextDev,
    // Shown instead of a blank/Chrome error page when the site can't load
    // (no network, DNS failure). It retries automatically when back online.
    errorPath: "offline.html",
  },
  android: {
    // Chrome DevTools (chrome://inspect) only for dev-server builds.
    webContentsDebuggingEnabled: isCleartextDev,
    appendUserAgent: "MaruthamFMS-Android",
  },
  plugins: {
    SystemBars: {
      // Pads the WebView clear of the status/navigation bars on Android 15+
      // edge-to-edge, without any change to the website's CSS.
      insetsHandling: "native",
      style: "DARK",
    },
    SplashScreen: {
      // Hidden by the shell as soon as the first page has loaded (or after a
      // safety timeout), so there is no white flash while Vercel responds.
      launchAutoHide: false,
      backgroundColor: BRAND_GREEN,
      showSpinner: true,
      androidSpinnerStyle: "small",
      spinnerColor: "#ffffff",
      splashFullScreen: false,
      splashImmersive: false,
    },
    Keyboard: {
      // Keeps focused inputs above the keyboard when the app draws edge-to-edge.
      resizeOnFullScreen: true,
    },
  },
};

export default config;
