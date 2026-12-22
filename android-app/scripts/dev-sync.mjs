// Point a DEBUG build at a dev server on your LAN, then sync.
//   node scripts/dev-sync.mjs http://192.168.1.20:3000
// Run `npm run sync` (without CAP_SERVER_URL) to go back to production.
import { execSync } from "node:child_process";
const url = process.argv[2];
if (!url || !/^https?:\/\/[^/]+$/.test(url)) {
  console.error("Usage: node scripts/dev-sync.mjs http://<LAN-IP>:3000");
  process.exit(1);
}
execSync("npx cap sync android", { stdio: "inherit", env: { ...process.env, CAP_SERVER_URL: url } });
console.log(`\nDebug app now loads ${url}. Rebuild/install the debug APK.`);
