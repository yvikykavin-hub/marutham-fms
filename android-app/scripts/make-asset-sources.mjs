// Builds the @capacitor/assets source images from the website logo.
//   node scripts/make-asset-sources.mjs && npx capacitor-assets generate --android
import sharp from "sharp";
const LOGO = "../app/public/icon-512x512.png"; // 1254x1254 round logo on white
const GREEN = "#2D6A4F", DARK = "#0f172a";
// The logo is a circle on a white square — mask it to the circle so no white
// box shows on the green splash or inside the adaptive icon.
const logo = async (size) => {
  const r = size / 2;
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${r}" cy="${r}" r="${r * 0.985}" fill="#fff"/></svg>`);
  return sharp(LOGO).resize(size, size).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
};
const canvas = (size, background) => sharp({ create: { width: size, height: size, channels: 4, background } });

// Legacy (square) launcher icon: full logo.
await sharp(LOGO).resize(1024, 1024).png().toFile("assets/icon-only.png");
// Adaptive icon: logo inside the 66% safe zone on a white background layer.
await canvas(1024, { r: 0, g: 0, b: 0, alpha: 0 }).composite([{ input: await logo(640), gravity: "center" }]).png().toFile("assets/icon-foreground.png");
await canvas(1024, "#ffffff").png().toFile("assets/icon-background.png");
// Splash (Android < 12 and plugin fallback): logo on brand green / dark slate.
await canvas(1280, GREEN).composite([{ input: await logo(560), gravity: "center" }]).png().toFile("assets/splash.png");
await canvas(1280, DARK).composite([{ input: await logo(560), gravity: "center" }]).png().toFile("assets/splash-dark.png");
console.log("asset sources written to assets/");
