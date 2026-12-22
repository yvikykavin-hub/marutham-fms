// Pure logic behind lib/saveFile.ts — no imports, so it can be unit-tested with
// mocked plugins. See saveFile.ts for how it is wired to Capacitor.

export type ExportLang = "en" | "ta";

const EXT_BY_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-excel": "xls",
  "text/csv": "csv",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Extension → MIME (so a generic "application/octet-stream" .xlsx still opens in Excel). */
export function mimeForFileName(fileName: string, fallback = "application/octet-stream"): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const found = Object.entries(EXT_BY_MIME).find(([, e]) => e === ext);
  return found ? found[0] : fallback;
}

/** Removes characters Android/Windows reject in file names and makes sure there is an extension. */
export function safeFileName(name: string, mime: string): string {
  let n = (name || "file").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  if (!n) n = "file";
  if (!/\.[A-Za-z0-9]{1,5}$/.test(n)) {
    const ext = EXT_BY_MIME[mime];
    if (ext) n = `${n}.${ext}`;
  }
  return n;
}

/** Uint8Array → base64 in chunks (no call-stack overflow on multi-MB files). */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return btoa(binary);
}

/** "data:application/pdf;base64,AAAA" → { mime, base64 }. Non-base64 data URLs are encoded. */
export function parseDataUrl(dataUrl: string): { mime: string; base64: string } {
  const m = /^data:([^;,]*)((?:;[^;,]*)*?),([\s\S]*)$/.exec(dataUrl);
  if (!m) throw new Error("Not a data URL");
  const mime = m[1] || "application/octet-stream";
  const isBase64 = /;base64/i.test(m[2]);
  const base64 = isBase64 ? m[3] : bytesToBase64(new TextEncoder().encode(decodeURIComponent(m[3])));
  return { mime, base64 };
}

/** The real reason, from Error, Capacitor plugin errors ({message, code}) or strings. */
export function describeError(err: unknown): string {
  if (!err) return "Unknown error";
  if (typeof err === "string") return err;
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object") {
    const o = err as { message?: unknown; errorMessage?: unknown; code?: unknown };
    const msg = typeof o.message === "string" ? o.message : typeof o.errorMessage === "string" ? o.errorMessage : "";
    const code = typeof o.code === "string" || typeof o.code === "number" ? ` (${o.code})` : "";
    if (msg) return msg + code;
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err);
}

// ── native save / open flow (dependencies injected) ──

export type NativeDirectory = "DOCUMENTS" | "EXTERNAL" | "CACHE";

export type NativeDeps = {
  /** Filesystem.writeFile — resolves with the file:// URI. */
  writeFile: (o: { path: string; data: string; directory: NativeDirectory; recursive: boolean }) => Promise<{ uri: string }>;
  /** FileOpener.open — the system viewer for this type. */
  openFile?: (o: { filePath: string; contentType: string; openWithDefault: boolean }) => Promise<void>;
  /** Share.share — share sheet (Drive, WhatsApp, Files…) when no viewer exists. */
  shareFile?: (o: { title: string; files: string[] }) => Promise<unknown>;
};

export type NativeSaveResult = {
  uri: string;
  directory: NativeDirectory;
  /** Human-readable folder shown in the success message. */
  location: { en: string; ta: string };
  /** How the file was presented to the user after saving. */
  presented: "opened" | "shared" | "saved-only";
};

const FOLDER = "Marutham";

export const LOCATION_LABEL: Record<NativeDirectory, { en: string; ta: string }> = {
  DOCUMENTS: { en: "Documents/Marutham", ta: "Documents/Marutham" },
  EXTERNAL: { en: "App storage (Android/data/com.marutham.fms/files/Marutham)", ta: "செயலி சேமிப்பு (Android/data/com.marutham.fms/files/Marutham)" },
  CACHE: { en: "temporary app storage", ta: "தற்காலிக சேமிப்பு" },
};

/**
 * Writes to Documents/Marutham (public; works without permission on Android 13+),
 * else to the app's own external folder (permanent, permission-free on all
 * versions), else to the cache — then opens it in the system viewer, falling
 * back to the share sheet. Throws with the real reason only if nothing could be written.
 * For `forViewing` (land documents) it goes straight to the cache.
 */
export async function saveAndPresentNative(
  deps: NativeDeps,
  file: { base64: string; fileName: string; mime: string; forViewing?: boolean }
): Promise<NativeSaveResult> {
  const order: NativeDirectory[] = file.forViewing ? ["CACHE"] : ["DOCUMENTS", "EXTERNAL", "CACHE"];
  const errors: string[] = [];
  let written: { uri: string; directory: NativeDirectory } | null = null;

  for (const directory of order) {
    try {
      const path = `${FOLDER}/${file.fileName}`;
      const res = await deps.writeFile({ path, data: file.base64, directory, recursive: true });
      written = { uri: res.uri, directory };
      break;
    } catch (e) {
      errors.push(`${directory}: ${describeError(e)}`);
    }
  }
  if (!written) throw new Error(`Could not write the file — ${errors.join("; ")}`);

  let presented: NativeSaveResult["presented"] = "saved-only";
  if (deps.openFile) {
    try {
      await deps.openFile({ filePath: written.uri, contentType: file.mime, openWithDefault: true });
      presented = "opened";
    } catch {
      // No app for this type (e.g. no Excel viewer) — offer the share sheet instead.
    }
  }
  if (presented === "saved-only" && deps.shareFile) {
    try {
      await deps.shareFile({ title: file.fileName, files: [written.uri] });
      presented = "shared";
    } catch {
      // User closed the share sheet, or sharing isn't possible — the file is still saved.
    }
  }

  return { uri: written.uri, directory: written.directory, location: LOCATION_LABEL[written.directory], presented };
}
