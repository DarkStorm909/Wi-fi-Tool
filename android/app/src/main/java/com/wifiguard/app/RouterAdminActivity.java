package com.wifiguard.app;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * An in-app view of the router's own administration UI. The router remains the
 * authority: the user logs in directly to it and credentials never enter WiFi Guard.
 * On the Connected Devices page, the user can import visible rows containing MACs.
 */
public class RouterAdminActivity extends Activity {
    private WebView webView;
    private ProgressBar progress;
    private TextView status;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String url = getIntent().getStringExtra("url");
        if (url == null || !url.matches("^http://(\\d{1,3}\\.){3}\\d{1,3}/?$")) {
            url = "http://192.168.128.1/";
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(15, 23, 42));

        TextView instructions = new TextView(this);
        instructions.setText("1. Log in  2. Open Connected Devices  3. Tap IMPORT VISIBLE CLIENTS");
        instructions.setTextColor(Color.WHITE);
        instructions.setTextSize(14);
        instructions.setPadding(24, 18, 24, 12);
        root.addView(instructions, new LinearLayout.LayoutParams(-1, -2));

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setPadding(16, 4, 16, 8);

        Button back = new Button(this);
        back.setText("BACK");
        back.setOnClickListener(v -> {
            if (webView.canGoBack()) webView.goBack(); else finish();
        });
        actions.addView(back, new LinearLayout.LayoutParams(0, -2, 1));

        Button reload = new Button(this);
        reload.setText("RELOAD");
        reload.setOnClickListener(v -> webView.reload());
        actions.addView(reload, new LinearLayout.LayoutParams(0, -2, 1));

        Button importButton = new Button(this);
        importButton.setText("IMPORT VISIBLE CLIENTS");
        importButton.setOnClickListener(v -> importVisibleClients());
        actions.addView(importButton, new LinearLayout.LayoutParams(0, -2, 2));
        root.addView(actions, new LinearLayout.LayoutParams(-1, -2));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress, new LinearLayout.LayoutParams(-1, 8));

        status = new TextView(this);
        status.setText("Opening " + url);
        status.setTextColor(Color.LTGRAY);
        status.setTextSize(12);
        status.setPadding(20, 8, 20, 8);
        root.addView(status, new LinearLayout.LayoutParams(-1, -2));

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        webView.addJavascriptInterface(new ClientImportBridge(), "WifiGuardImport");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String loadedUrl) {
                status.setText("Router page ready — navigate to its Connected Devices page");
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });
        root.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        webView.loadUrl(url);
    }

    private void importVisibleClients() {
        status.setText("Reading visible device rows from the router page…");
        // Same-origin router frames are included. The extractor only returns rows with a MAC address.
        String script = "(function(){try{" +
                "var out=[],seen={};" +
                "function clean(s){return (s||'').replace(/\\s+/g,' ').trim();}" +
                "function scan(doc){" +
                "var nodes=doc.querySelectorAll('tr,li,[class*=device],[class*=client],[id*=device],[id*=client],.list-group-item');" +
                "for(var i=0;i<nodes.length;i++){var text=clean(nodes[i].innerText);" +
                "var mm=text.match(/(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}/);if(!mm)continue;" +
                "var mac=mm[0].replace(/-/g,':').toUpperCase();if(seen[mac])continue;" +
                "var im=text.match(/(?:^|[^0-9])((?:25[0-5]|2[0-4]\\d|1?\\d?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)){3})(?:[^0-9]|$)/);" +
                "var ip=im?im[1]:'';var cells=nodes[i].querySelectorAll('td,th,[class*=name],[class*=host]');var name='';" +
                "for(var c=0;c<cells.length;c++){var t=clean(cells[c].innerText);if(t&&t.length<80&&!t.match(/(?:[0-9A-Fa-f]{2}[:-]){5}/)&&!t.match(/^\\d+\\.\\d+\\.\\d+\\.\\d+$/)&&!t.match(/mac|address|online|connected/i)){name=t;break;}}" +
                "if(!name)name='Connected device';seen[mac]=1;out.push({mac:mac,ip:ip,name:name});}" +
                "for(var f=0;f<doc.querySelectorAll('iframe,frame').length;f++){try{scan(doc.querySelectorAll('iframe,frame')[f].contentDocument);}catch(e){}}}" +
                "scan(document);WifiGuardImport.saveClients(JSON.stringify(out),document.title||'',location.href);" +
                "}catch(e){WifiGuardImport.importError(String(e));}})();";
        webView.evaluateJavascript(script, null);
    }

    public class ClientImportBridge {
        @JavascriptInterface
        public void saveClients(String json, String title, String pageUrl) {
            runOnUiThread(() -> {
                try {
                    JSONArray input = new JSONArray(json);
                    JSONArray valid = new JSONArray();
                    for (int i = 0; i < input.length(); i++) {
                        JSONObject item = input.optJSONObject(i);
                        if (item == null) continue;
                        String mac = item.optString("mac", "").toUpperCase();
                        if (!mac.matches("([0-9A-F]{2}:){5}[0-9A-F]{2}")) continue;
                        JSONObject safe = new JSONObject();
                        safe.put("mac", mac);
                        safe.put("ip", item.optString("ip", ""));
                        safe.put("name", item.optString("name", "Connected device"));
                        valid.put(safe);
                    }
                    getSharedPreferences("wifi_guard_router", MODE_PRIVATE).edit()
                            .putString("clients", valid.toString())
                            .putString("pageTitle", title == null ? "" : title)
                            .putString("pageUrl", pageUrl == null ? "" : pageUrl)
                            .putLong("importedAt", System.currentTimeMillis())
                            .apply();
                    status.setText("Imported " + valid.length() + " router-reported client(s). Return to WiFi Guard and refresh.");
                    Toast.makeText(RouterAdminActivity.this,
                            "Imported " + valid.length() + " connected client(s)", Toast.LENGTH_LONG).show();
                } catch (Exception e) {
                    status.setText("Import failed: " + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void importError(String message) {
            runOnUiThread(() -> status.setText("Import failed: " + message));
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.removeJavascriptInterface("WifiGuardImport");
            webView.destroy();
        }
        super.onDestroy();
    }
}
