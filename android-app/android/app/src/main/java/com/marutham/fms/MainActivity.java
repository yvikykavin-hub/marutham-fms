package com.marutham.fms;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Local plugins must be registered before the bridge starts.
        registerPlugin(MaruthamNativePlugin.class);
        super.onCreate(savedInstanceState);

        // Back button: go back through the app's pages; on the Dashboard, the
        // login page or the offline screen, leave the app.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    finish();
                    return;
                }
                String path = "/";
                String url = webView.getUrl();
                if (url != null) {
                    Uri parsed = Uri.parse(url);
                    if (parsed.getPath() != null) path = parsed.getPath();
                }
                boolean isExitScreen =
                    path.isEmpty() || path.equals("/") || path.equals("/login") || path.endsWith("offline.html");
                if (!isExitScreen && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    // Keep the app (and its session) in memory, like the home button.
                    moveTaskToBack(true);
                }
            }
        });
    }

    @Override
    public void onPause() {
        super.onPause();
        // Persist the Supabase session cookies right away, so a swipe-away or
        // low-memory kill doesn't sign the user out.
        CookieManager.getInstance().flush();
    }
}
