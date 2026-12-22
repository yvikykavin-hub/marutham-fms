// Re-encodes the generated launcher/splash PNGs as palette PNGs (much smaller,
// visually identical for this illustration). Run after `capacitor-assets generate`.
import sharp from "sharp";
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const root = "android/app/src/main/res";
let before = 0, after = 0;
for (const dir of readdirSync(root)) {
  if (!/^(drawable|mipmap)/.test(dir)) continue;
  for (const f of readdirSync(join(root, dir))) {
    if (!f.endsWith(".png")) continue;
    const p = join(root, dir, f);
    const orig = statSync(p).size;
    const buf = await sharp(p).png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toBuffer();
    before += orig;
    if (buf.length < orig) { writeFileSync(p, buf); after += buf.length; } else after += orig;
  }
}
console.log(`res PNGs: ${(before / 1048576).toFixed(2)} MB -> ${(after / 1048576).toFixed(2)} MB`);
