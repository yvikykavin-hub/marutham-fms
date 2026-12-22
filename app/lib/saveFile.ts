"use client";

// One place for every file the app gives the user (Excel, PDF, documents).
//
// Web: unchanged browser behaviour (file-saver download / new tab).
// Android app (Capacitor WebView ignores <a download> and blob URLs):
//   base64 → @capacitor/filesystem (Documents/Marutham → app storage → cache)
//   → open in the system viewer (@capacitor-community/file-opener)
//   → or the share sheet (@capacitor/share).
// Every failure surfaces as a visible, bilingual toast with the real reason.

import { Capacitor, registerPlugin } from "@capacitor/core";
import { saveAs } from "file-saver";
import toast from "react-hot-toast";
import {
  bytesToBase64,
  describeError,
  parseDataUrl,
  safeFileName,
  saveAndPresentNative,
  type ExportLang,
  type NativeDeps,
} from "./fileExport";

type FileData = Blob | ArrayBuffer | Uint8Array;

// The Android shell's own plugin (present since the first APK). Used only when
// the installed APK doesn't have the Filesystem plugins yet.
type MaruthamNativePlugin = {
  saveFile(o: { data: string; mime: string; name: string; lang: string }): Promise<{ uri?: string }>;
  openFile(o: { data: string; mime: string; name: string; lang: string }): Promise<void>;
};
const MaruthamNative = registerPlugin<MaruthamNativePlugin>("MaruthamNative");

export const isNativeApp = (): boolean => Capacitor.isNativePlatform();

/** Is this native plugin compiled into the installed APK? */
function hasNativePlugin(name: string): boolean {
  const headers = (window as unknown as { Capacitor?: { PluginHeaders?: { name: string }[] } }).Capacitor?.PluginHeaders;
  return !!headers?.some((h) => h.name === name);
}

async function toBytes(data: FileData): Promise<Uint8Array> {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return new Uint8Array(await data.arrayBuffer());
}

async function nativeDeps(): Promise<NativeDeps | null> {
  if (!hasNativePlugin("Filesystem")) return null;
  const [{ Filesystem }, opener, share] = await Promise.all([
    import("@capacitor/filesystem"),
    hasNativePlugin("FileOpener") ? import("@capacitor-community/file-opener") : Promise.resolve(null),
    hasNativePlugin("Share") ? import("@capacitor/share") : Promise.resolve(null),
  ]);
  return {
    writeFile: (o) =>
      Filesystem.writeFile({ path: o.path, data: o.data, directory: o.directory as never, recursive: o.recursive }),
    openFile: opener ? (o) => opener.FileOpener.open(o) : undefined,
    shareFile: share ? (o) => share.Share.share({ title: o.title, files: o.files, dialogTitle: o.title }).then(() => undefined) : undefined,
  };
}

export type SaveOutcome = { native: boolean; location?: { en: string; ta: string }; presented?: string };

/** Saves a file for the user. Throws with the real reason on failure. */
export async function saveFile(opts: { data: FileData; fileName: string; mime: string; lang: ExportLang }): Promise<SaveOutcome> {
  const fileName = safeFileName(opts.fileName, opts.mime);

  if (!isNativeApp()) {
    const blob = opts.data instanceof Blob ? opts.data : new Blob([opts.data as BlobPart], { type: opts.mime });
    saveAs(blob, fileName);
    return { native: false };
  }

  const base64 = bytesToBase64(await toBytes(opts.data));
  const deps = await nativeDeps();
  if (deps) {
    const r = await saveAndPresentNative(deps, { base64, fileName, mime: opts.mime });
    return { native: true, location: r.location, presented: r.presented };
  }
  if (hasNativePlugin("MaruthamNative")) {
    await MaruthamNative.saveFile({ data: base64, mime: opts.mime, name: fileName, lang: opts.lang });
    return { native: true, location: { en: "Downloads/Marutham", ta: "Downloads/Marutham" }, presented: "opened" };
  }
  throw new Error("This app version can't save files. Please install the latest Marutham FMS APK.");
}

/** Shows a document (image/PDF data URL) to the user. Throws with the real reason on failure. */
export async function openDocument(opts: { dataUrl: string; fileName: string; lang: ExportLang }): Promise<void> {
  const { mime, base64 } = parseDataUrl(opts.dataUrl);
  const fileName = safeFileName(opts.fileName, mime);

  if (!isNativeApp()) {
    // Web: same as before — a new tab showing the image / PDF.
    const tab = window.open();
    if (!tab) throw new Error("Pop-up blocked — allow pop-ups for this site");
    tab.document.write(
      mime === "application/pdf"
        ? `<iframe src="${opts.dataUrl}" width="100%" height="100%" style="border:0"></iframe>`
        : `<img src="${opts.dataUrl}" style="max-width:100%;height:auto;display:block;margin:0 auto;" />`
    );
    return;
  }

  const deps = await nativeDeps();
  if (deps) {
    const r = await saveAndPresentNative(deps, { base64, fileName, mime, forViewing: true });
    if (r.presented === "saved-only") throw new Error("No app found to open this file");
    return;
  }
  if (hasNativePlugin("MaruthamNative")) {
    await MaruthamNative.openFile({ data: base64, mime, name: fileName, lang: opts.lang });
    return;
  }
  throw new Error("This app version can't open files. Please install the latest Marutham FMS APK.");
}

/** Visible, bilingual error with the real reason. */
export function showFileError(err: unknown, lang: ExportLang, action: "export" | "open" = "export") {
  console.error(`[file ${action}]`, err);
  const reason = describeError(err);
  const prefix =
    action === "open"
      ? lang === "ta" ? "கோப்பைத் திறக்க முடியவில்லை" : "Could not open the file"
      : lang === "ta" ? "பதிவிறக்கம் தோல்வி" : "Download failed";
  toast.error(`${prefix}: ${reason}`, { duration: 8000 });
}

/** Success message in the app (the browser shows its own download UI on the web). */
export function showFileSaved(outcome: SaveOutcome, fileName: string, lang: ExportLang) {
  if (!outcome.native || !outcome.location) return;
  const where = lang === "ta" ? outcome.location.ta : outcome.location.en;
  toast.success(lang === "ta" ? `✅ சேமிக்கப்பட்டது: ${fileName}\n📁 ${where}` : `✅ Saved: ${fileName}\n📁 ${where}`, { duration: 6000 });
}

/** saveFile + toasts; never throws. Returns true when the file was saved. */
export async function exportFile(opts: { data: FileData; fileName: string; mime: string; lang: ExportLang }): Promise<boolean> {
  try {
    const outcome = await saveFile(opts);
    showFileSaved(outcome, safeFileName(opts.fileName, opts.mime), opts.lang);
    return true;
  } catch (err) {
    showFileError(err, opts.lang, "export");
    return false;
  }
}
