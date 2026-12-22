package com.marutham.fms;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.MediaStore;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebView;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.util.PermissionHelper;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Same as Capacitor's chrome client, except that a file input accepting images
 * (and without the `capture` attribute) offers the camera next to the gallery
 * and files — so a milk card or patta photo can be taken straight from the form.
 */
public class MaruthamChromeClient extends BridgeWebChromeClient {

    private final Bridge bridge;
    private final ActivityResultLauncher<Intent> chooserLauncher;
    private ValueCallback<Uri[]> pendingCallback;
    private File cameraFile;
    private Uri cameraUri;

    public MaruthamChromeClient(Bridge bridge) {
        super(bridge);
        this.bridge = bridge;
        this.chooserLauncher = bridge.registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> deliver(result.getResultCode(), result.getData())
        );
    }

    @Override
    public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams params) {
        String[] mimes = toMimeTypes(params.getAcceptTypes());
        boolean acceptsImages = false;
        for (String m : mimes) {
            if (m.startsWith("image/")) {
                acceptsImages = true;
                break;
            }
        }
        if (params.isCaptureEnabled() || !acceptsImages || !cameraAllowed()) {
            return super.onShowFileChooser(webView, filePathCallback, params);
        }

        if (pendingCallback != null) pendingCallback.onReceiveValue(null);
        pendingCallback = filePathCallback;

        Intent content = new Intent(Intent.ACTION_GET_CONTENT);
        content.addCategory(Intent.CATEGORY_OPENABLE);
        content.setType(mimes.length == 1 ? mimes[0] : "*/*");
        if (mimes.length > 1) content.putExtra(Intent.EXTRA_MIME_TYPES, mimes);
        if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) content.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);

        boolean tamil = Locale.getDefault().getLanguage().equals("ta");
        Intent chooser = Intent.createChooser(content, tamil ? "புகைப்படம் / கோப்பு" : "Photo or file");
        Intent camera = cameraIntent();
        if (camera != null) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { camera });

        try {
            chooserLauncher.launch(chooser);
            return true;
        } catch (Exception e) {
            pendingCallback = null;
            return super.onShowFileChooser(webView, filePathCallback, params);
        }
    }

    /** ACTION_IMAGE_CAPTURE needs no permission unless the app declares CAMERA. */
    private boolean cameraAllowed() {
        Context ctx = bridge.getContext();
        return (
            !PermissionHelper.hasDefinedPermission(ctx, Manifest.permission.CAMERA) ||
            PermissionHelper.hasPermissions(ctx, new String[] { Manifest.permission.CAMERA })
        );
    }

    private Intent cameraIntent() {
        Context ctx = bridge.getContext();
        Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        if (intent.resolveActivity(ctx.getPackageManager()) == null) return null;
        try {
            File dir = new File(ctx.getCacheDir(), "camera");
            if (!dir.exists() && !dir.mkdirs()) return null;
            cameraFile = File.createTempFile("photo_", ".jpg", dir);
            cameraUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", cameraFile);
        } catch (IOException | IllegalArgumentException e) {
            cameraFile = null;
            cameraUri = null;
            return null;
        }
        intent.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
        intent.setClipData(ClipData.newRawUri("", cameraUri));
        intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return intent;
    }

    private void deliver(int resultCode, Intent data) {
        if (pendingCallback == null) return;
        Uri[] result = null;
        if (resultCode == Activity.RESULT_OK) {
            if (data != null && data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                ClipData clip = data.getClipData();
                List<Uri> uris = new ArrayList<>();
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri u = clip.getItemAt(i).getUri();
                    if (u != null && !u.equals(cameraUri)) uris.add(u);
                }
                if (!uris.isEmpty()) result = uris.toArray(new Uri[0]);
            }
            if (result == null && data != null && data.getData() != null) {
                result = new Uri[] { data.getData() };
            }
            if (result == null && cameraFile != null && cameraFile.length() > 0) {
                result = new Uri[] { cameraUri };
            }
        }
        pendingCallback.onReceiveValue(result);
        pendingCallback = null;
    }

    /** accept="image/*,.pdf,.jpg" → ["image/*","application/pdf","image/jpeg"] */
    private static String[] toMimeTypes(String[] accept) {
        Set<String> out = new LinkedHashSet<>();
        if (accept != null) {
            for (String raw : accept) {
                if (raw == null) continue;
                for (String part : raw.split(",")) {
                    String t = part.trim().toLowerCase(Locale.ROOT);
                    if (t.isEmpty()) continue;
                    if (t.startsWith(".")) {
                        String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.substring(1));
                        if (m != null) out.add(m);
                    } else {
                        out.add(t);
                    }
                }
            }
        }
        if (out.isEmpty()) out.add("*/*");
        return out.toArray(new String[0]);
    }
}
