package com.marutham.fms;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;

/**
 * Small native bridge for things an Android WebView can't do on its own.
 *
 *  - saveFile: Excel/PDF exports (blob: / data: downloads) → Downloads/Marutham, then offer to open.
 *  - openFile: land documents / drawings ("view" used window.open + document.write,
 *    which returns null in a WebView) → opened in the phone's own viewer.
 *  - serverUrl: lets the local offline page retry the configured site (dev or production).
 *
 * The JS shim (assets/marutham-shim.js) is injected after every page load and
 * routes those web calls here, so the website itself needs no changes.
 */
@CapacitorPlugin(name = "MaruthamNative")
public class MaruthamNativePlugin extends Plugin {

    private static final String DOWNLOAD_SUBDIR = "Marutham";
    private boolean splashHidden = false;
    private String shimSource;

    @Override
    public void load() {
        shimSource = readAsset("marutham-shim.js");

        // Image file inputs also offer the camera (milk cards, tractor photos, land documents).
        bridge.getWebView().setWebChromeClient(new MaruthamChromeClient(bridge));

        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                if (shimSource != null) webView.evaluateJavascript(shimSource, null);
                hideSplash(webView);
            }

            @Override
            public void onReceivedError(WebView webView) {
                // errorPath (offline.html) takes over; make sure the splash doesn't cover it.
                hideSplash(webView);
            }
        });

        // Safety net: never leave the splash up if the first load hangs.
        new Handler(Looper.getMainLooper()).postDelayed(() -> hideSplash(bridge.getWebView()), 12000);
    }

    private void hideSplash(WebView webView) {
        if (splashHidden || webView == null) return;
        splashHidden = true;
        webView.evaluateJavascript(
            "try{window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.SplashScreen&&Capacitor.Plugins.SplashScreen.hide({fadeOutDuration:250})}catch(e){}",
            null
        );
    }

    private String readAsset(String name) {
        try (java.io.InputStream in = getContext().getAssets().open(name)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (IOException e) {
            return null;
        }
    }

    @PluginMethod
    public void serverUrl(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("url", bridge.getServerUrl() != null ? bridge.getServerUrl() : bridge.getAppUrl());
        call.resolve(ret);
    }

    /** Save to Downloads/Marutham and offer to open it. */
    @PluginMethod
    public void saveFile(PluginCall call) {
        lang = call.getString("lang", lang);
        String data = call.getString("data");
        String mime = call.getString("mime", "application/octet-stream");
        String name = safeName(call.getString("name", "download"), mime);
        if (data == null) {
            call.reject("No data");
            return;
        }
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            Uri uri = writeToDownloads(bytes, mime, name);
            toast((isTamil() ? "பதிவிறக்கப்பட்டது: " : "Saved to Downloads: ") + name);
            openUri(uri, mime, false);
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            call.resolve(ret);
        } catch (Exception e) {
            toast(isTamil() ? "சேமிக்க முடியவில்லை" : "Could not save the file");
            call.reject("Save failed", e);
        }
    }

    /** Open a document in the phone's viewer (kept in the app cache, not Downloads). */
    @PluginMethod
    public void openFile(PluginCall call) {
        lang = call.getString("lang", lang);
        String data = call.getString("data");
        String mime = call.getString("mime", "application/octet-stream");
        String name = safeName(call.getString("name", "document"), mime);
        if (data == null) {
            call.reject("No data");
            return;
        }
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            File dir = new File(getContext().getCacheDir(), "shared");
            if (!dir.exists() && !dir.mkdirs()) throw new IOException("cache dir");
            File file = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            openUri(uri, mime, true);
            call.resolve();
        } catch (Exception e) {
            toast(isTamil() ? "திறக்க முடியவில்லை" : "Could not open the document");
            call.reject("Open failed", e);
        }
    }

    private Uri writeToDownloads(byte[] bytes, String mime, String name) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = getContext().getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + DOWNLOAD_SUBDIR);
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IOException("MediaStore insert failed");
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("No output stream");
                out.write(bytes);
            }
            return uri;
        }
        // Android 7–9: app-specific Downloads folder (no storage permission needed).
        File dir = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), DOWNLOAD_SUBDIR);
        if (!dir.exists() && !dir.mkdirs()) throw new IOException("downloads dir");
        File file = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
    }

    private void openUri(Uri uri, String mime, boolean toastIfNoApp) {
        getActivity().runOnUiThread(() -> {
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.setDataAndType(uri, mime);
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getActivity().startActivity(Intent.createChooser(view, isTamil() ? "திற" : "Open with"));
            } catch (ActivityNotFoundException e) {
                if (toastIfNoApp) toast(isTamil() ? "இந்த கோப்பைத் திறக்க செயலி இல்லை" : "No app found to open this file");
            }
        });
    }

    private static String safeName(String raw, String mime) {
        String name = raw == null ? "file" : raw.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        if (name.isEmpty()) name = "file";
        if (!name.contains(".")) {
            String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
            if (ext != null) name = name + "." + ext;
        }
        return name;
    }

    // App language comes from the web app (its own setting), falling back to the phone's.
    private String lang = null;

    private boolean isTamil() {
        if (lang != null) return lang.equals("ta");
        return Locale.getDefault().getLanguage().equals("ta");
    }

    private void toast(String msg) {
        getActivity().runOnUiThread(() -> Toast.makeText(getContext(), msg, Toast.LENGTH_LONG).show());
    }
}
