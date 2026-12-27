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
    private String actionType = "";
    private String actionMac = "";
    private String actionIp = "";
    private int downloadKbps = 0;
    private int uploadKbps = 0;
    private int totalLimitMB = 0;
    private int alertPercent = 90;
    private Button routerActionButton;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String url = getIntent().getStringExtra("url");
        if (url == null || !url.matches("^http://(\\d{1,3}\\.){3}\\d{1,3}/?$")) {
            url = "http://192.168.128.1/";
        }
        String requestedMac = getIntent().getStringExtra("mac");
        String requestedAction = getIntent().getStringExtra("action");
        if (("block".equals(requestedAction) || "unblock".equals(requestedAction)) && requestedMac != null
                && requestedMac.toUpperCase().matches("([0-9A-F]{2}:){5}[0-9A-F]{2}")) {
            actionType = requestedAction;
            actionMac = requestedMac.toUpperCase();
        } else if ("dataLimit".equals(requestedAction)) {
            int requestedMB = getIntent().getIntExtra("totalLimitMB", 0);
            int requestedAlert = getIntent().getIntExtra("alertPercent", 90);
            if (requestedMB > 0 && requestedAlert >= 1 && requestedAlert <= 100) {
                actionType = "dataLimit";
                totalLimitMB = requestedMB;
                alertPercent = requestedAlert;
            }
        } else if ("limit".equals(requestedAction)) {
            String requestedIp = getIntent().getStringExtra("ip");
            int requestedDown = getIntent().getIntExtra("downloadKbps", 0);
            int requestedUp = getIntent().getIntExtra("uploadKbps", 0);
            if (requestedIp != null && requestedIp.matches("^(\\d{1,3}\\.){3}\\d{1,3}$")
                    && requestedDown > 0 && requestedUp > 0) {
                actionType = "limit";
                actionIp = requestedIp;
                downloadKbps = requestedDown;
                uploadKbps = requestedUp;
            }
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(15, 23, 42));

        TextView instructions = new TextView(this);
        instructions.setText("block".equals(actionType)
                ? "Log in if requested, then tap the red button to add this MAC to the router blacklist."
                : "unblock".equals(actionType)
                ? "Log in if requested, then tap the green button to remove this MAC from the router blacklist."
                : "limit".equals(actionType)
                ? "Log in if requested, then tap the blue button to apply a real router speed cap."
                : "dataLimit".equals(actionType)
                ? "Log in, then apply the router-wide monthly data plan. Note: 601ZT warns at the threshold; it does not guarantee an unattended hard cutoff."
                : "1. Log in  2. Open Connected Devices  3. Import clients or sync router traffic");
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
        importButton.setText("IMPORT CLIENTS");
        importButton.setOnClickListener(v -> importVisibleClients());
        actions.addView(importButton, new LinearLayout.LayoutParams(0, -2, 1));

        Button syncButton = new Button(this);
        syncButton.setText("SYNC TRAFFIC");
        syncButton.setOnClickListener(v -> syncRouterTraffic());
        actions.addView(syncButton, new LinearLayout.LayoutParams(0, -2, 1));
        root.addView(actions, new LinearLayout.LayoutParams(-1, -2));

        if (!actionType.isEmpty()) {
            routerActionButton = new Button(this);
            if ("block".equals(actionType)) {
                routerActionButton.setText("BLOCK " + actionMac + " ON POCKET WIFI");
                routerActionButton.setBackgroundColor(Color.rgb(190, 24, 93));
                routerActionButton.setOnClickListener(v -> blockMacOnRouter());
            } else if ("unblock".equals(actionType)) {
                routerActionButton.setText("UNBLOCK " + actionMac + " ON POCKET WIFI");
                routerActionButton.setBackgroundColor(Color.rgb(5, 150, 105));
                routerActionButton.setOnClickListener(v -> unblockMacOnRouter());
            } else if ("dataLimit".equals(actionType)) {
                routerActionButton.setText("SET TOTAL PLAN: " + totalLimitMB + " MB · ALERT AT " + alertPercent + "%");
                routerActionButton.setBackgroundColor(Color.rgb(217, 119, 6));
                routerActionButton.setOnClickListener(v -> applyTotalDataLimit());
            } else {
                routerActionButton.setText("APPLY " + (downloadKbps / 8) + "↓ / " + (uploadKbps / 8) + "↑ KB/s TO " + actionIp);
                routerActionButton.setBackgroundColor(Color.rgb(37, 99, 235));
                routerActionButton.setOnClickListener(v -> applySpeedLimit());
            }
            routerActionButton.setTextColor(Color.WHITE);
            LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(-1, -2);
            actionParams.setMargins(16, 4, 16, 10);
            root.addView(routerActionButton, actionParams);
        }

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

    private void syncRouterTraffic() {
        status.setText("Reading accurate traffic counters from the Pocket WiFi…");
        String script = "(function(){" +
                "var base='/goform/goform_get_cmd_process?isTest=false&_='+(Date.now())+'&cmd=';" +
                "var totals='monthly_tx_bytes,monthly_rx_bytes,realtime_tx_thrpt,realtime_rx_thrpt,realtime_tx_bytes,realtime_rx_bytes,realtime_time,data_volume_limit_switch,data_volume_limit_size,data_volume_limit_unit,loginfo';" +
                "Promise.all([fetch(base+'station_list',{credentials:'include'}).then(function(r){return r.json();})," +
                "fetch(base+totals+'&multi_data=1',{credentials:'include'}).then(function(r){return r.json();})])" +
                ".then(function(x){WifiGuardImport.saveTraffic(JSON.stringify(x[0].station_list||[]),JSON.stringify(x[1]||{}));})" +
                ".catch(function(e){WifiGuardImport.importError('Traffic sync failed: '+e);});})();";
        webView.evaluateJavascript(script, null);
    }

    private void applyTotalDataLimit() {
        if (!"dataLimit".equals(actionType)) return;
        status.setText("Applying the router-wide monthly data plan…");
        routerActionButton.setEnabled(false);
        String script = "(function(){var mb='" + totalLimitMB + "',pct='" + alertPercent + "';" +
                "function done(ok,msg){WifiGuardImport.dataLimitResult(ok,parseInt(mb),parseInt(pct),msg||'');}" +
                "function fallback(){var p={goformId:'DATA_LIMIT_SETTING',isTest:'false',data_volume_limit_switch:'1',data_volume_limit_unit:'data',data_volume_limit_size:mb+'_1',data_volume_alert_percent:pct,data_remind_sms_switch:'0'};" +
                "var token=(document.querySelector('[name=CSRFToken]')||{}).value;if(token)p.CSRFToken=token;" +
                "fetch('/goform/goform_set_cmd_process',{method:'POST',credentials:'include',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest'},body:new URLSearchParams(p).toString()})" +
                ".then(function(r){return r.json();}).then(function(x){done(x.result==='success'||x.result==='0',x.result==='success'||x.result==='0'?'Router saved the monthly data plan.':'Router rejected the plan: '+String(x.result));}).catch(function(e){done(false,String(e));});}" +
                "try{if(window.require){window.require(['service'],function(service){try{service.setTrafficAlertInfo({dataLimitChecked:'1',dataLimitTypeChecked:'1',limitDataMonth:mb+'_1',alertDataReach:pct,data_remind_sms_switch:'0',data_remind_sms_number:'',data_remind_sms_content:''},function(r){done(r&&r.result==='success',r&&r.result==='success'?'Router saved the monthly data plan.':'Router rejected the plan.');},function(){done(false,'Router rejected the plan.');});}catch(e){fallback();}},function(){fallback();});}else fallback();}catch(e){fallback();}})();";
        webView.evaluateJavascript(script, null);
    }

    private void applySpeedLimit() {
        if (!"limit".equals(actionType)) return;
        status.setText("Checking 601ZT speed-limit support…");
        routerActionButton.setEnabled(false);
        String script = "(function(){var ip='" + actionIp + "',down='" + downloadKbps + "',up='" + uploadKbps + "';" +
                "function done(ok,msg){WifiGuardImport.speedLimitResult(ok,ip,parseInt(down),parseInt(up),msg||'');}" +
                "function fallback(){var cmds='RateLimitEnable,RateLimitRules_0,RateLimitRules_1,RateLimitRules_2,RateLimitRules_3,RateLimitRules_4,RateLimitRules_5,RateLimitRules_6,RateLimitRules_7,RateLimitRules_8,RateLimitRules_9,loginfo';" +
                "fetch('/goform/goform_get_cmd_process?isTest=false&multi_data=1&cmd='+cmds+'&_='+(Date.now()),{credentials:'include'}).then(function(r){return r.json();}).then(function(info){" +
                "if(info.loginfo&&info.loginfo!=='ok'){done(false,'Router login expired. Log in and try again.');return;}" +
                "if(typeof info.RateLimitEnable==='undefined'||info.RateLimitEnable===''){done(false,'This 601ZT firmware does not expose per-device speed limiting.');return;}" +
                "for(var i=0;i<10;i++){var rule=String(info['RateLimitRules_'+i]||'');if(rule.split(',')[0]===ip){done(false,'A speed rule already exists for this IP. Delete it in Settings > Firewall > Rate Limit before replacing it.');return;}}" +
                "function post(p){p.isTest='false';var token=(document.querySelector('[name=CSRFToken]')||{}).value;if(token)p.CSRFToken=token;return fetch('/goform/goform_set_cmd_process',{method:'POST',credentials:'include',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest'},body:new URLSearchParams(p).toString()}).then(function(r){return r.json();});}" +
                "post({goformId:'ADD_RATE_LIMIT',RateLimitEnable:'1'}).then(function(){return post({goformId:'ADD_RATE_LIMIT',ip_address:ip,download_speed:down,upload_speed:up,comment:'WiFi Guard'});}).then(function(r){done(r.result==='success'||r.result==='0',r.result==='success'||r.result==='0'?'Router confirmed the speed cap.':'Router rejected speed cap: '+r.result);}).catch(function(e){done(false,String(e));});" +
                "}).catch(function(e){done(false,'Could not query rate-limit API: '+e);});}" +
                "try{if(window.require){window.require(['service'],function(service){try{var info=service.getRateLimit();if(!info||typeof info.RateLimitEnable==='undefined'){fallback();return;}" +
                "var rules=info.RateLimitRules||[];for(var i=0;i<rules.length;i++){if(String(rules[i].ip_address)===ip){done(false,'A speed rule already exists for this IP. Remove it before replacing it.');return;}}" +
                "service.enableRateLimit({RateLimitEnable:'1'},function(er){if(!er||er.result!=='success'){done(false,'Router could not enable rate limiting.');return;}service.setRateLimit({ip_address:ip,download_speed:down,upload_speed:up,comment:'WiFi Guard'},function(r){done(r&&r.result==='success',r&&r.result==='success'?'Router confirmed the speed cap.':'Router rejected the speed cap.');},function(){done(false,'Router rejected the speed cap.');});});" +
                "}catch(e){fallback();}},function(){fallback();});}else fallback();}catch(e){fallback();}})();";
        webView.evaluateJavascript(script, null);
    }

    private void unblockMacOnRouter() {
        if (!"unblock".equals(actionType) || actionMac.isEmpty()) return;
        status.setText("Removing the MAC from the Pocket WiFi blacklist…");
        routerActionButton.setEnabled(false);
        String script = "(function(){var target='" + actionMac + "';" +
                "function done(ok,msg){WifiGuardImport.unblockResult(ok,target,msg||'');}" +
                "function apply(info,setter){try{if(!info){done(false,'Could not read MAC filter settings. Log in first.');return;}" +
                "var mode=String(info.ACL_mode||info.macFilteringMode||'0');if(mode==='1'){done(false,'Router is in Allow-list mode; this MAC is not controlled by the blacklist.');return;}" +
                "var list=String(info.wifi_mac_black_list||'').split(';').filter(Boolean);var hosts=String(info.wifi_hostname_black_list||'').split(';');var next=[],nextHosts=[],found=false;" +
                "for(var i=0;i<list.length;i++){if(list[i].toUpperCase()===target){found=true;}else{next.push(list[i]);if(hosts[i])nextHosts.push(hosts[i]);}}" +
                "if(!found){done(true,'This MAC was not in the router blacklist.');return;}setter({ACL_mode:'2',macFilteringMode:'2',wifi_mac_black_list:next.join(';'),wifi_hostname_black_list:nextHosts.join(';')});" +
                "}catch(e){done(false,String(e));}}" +
                "function fallback(){fetch('/goform/goform_get_cmd_process?cmd=ACL_mode,wifi_mac_black_list,wifi_hostname_black_list,loginfo&multi_data=1&_='+(Date.now()),{credentials:'include'}).then(function(r){return r.json();}).then(function(info){" +
                "if(info.loginfo&&info.loginfo!=='ok'){done(false,'Router login expired. Log in and try again.');return;}apply(info,function(p){p.goformId='WIFI_MAC_FILTER';p.isTest='false';var token=(document.querySelector('[name=CSRFToken]')||{}).value;if(token)p.CSRFToken=token;" +
                "fetch('/goform/goform_set_cmd_process',{method:'POST',credentials:'include',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest'},body:new URLSearchParams(p).toString()}).then(function(r){return r.json();}).then(function(x){done(x.result==='success'||x.result==='0',x.result==='success'||x.result==='0'?'Router confirmed the MAC was unblocked.':'Router rejected the change: '+String(x.result));}).catch(function(e){done(false,String(e));});});}).catch(function(e){done(false,'Could not access the 601ZT API: '+e);});}" +
                "try{if(window.require){window.require(['service'],function(service){try{var info=service.getMacFilterInfo();apply(info,function(p){service.setMacFilter(p,function(r){done(r&&r.result==='success',r&&r.result==='success'?'Router confirmed the MAC was unblocked.':'Router rejected the change.');},function(){done(false,'Router rejected the change.');});});}catch(e){fallback();}},function(){fallback();});}else fallback();}catch(e){fallback();}})();";
        webView.evaluateJavascript(script, null);
    }

    private void blockMacOnRouter() {
        if (actionMac.isEmpty()) return;
        status.setText("Reading the router blacklist and applying a real MAC filter rule…");
        routerActionButton.setEnabled(false);

        // First use the 601ZT/ZTE page's own service module. It supplies the active login
        // session and firmware-specific CSRF token. A direct goform fallback supports variants.
        String script = "(function(){" +
                "var target='" + actionMac + "';" +
                "function done(ok,msg){WifiGuardImport.actionResult(ok,target,msg||'');}" +
                "function apply(info,setter){try{" +
                "if(!info){done(false,'Could not read MAC filter settings. Log in first.');return;}" +
                "var mode=String(info.ACL_mode||info.macFilteringMode||'0');" +
                "if(mode==='1'){done(false,'Router is in Allow-list mode. Blocking one MAC would change its security policy, so no change was made.');return;}" +
                "var selfMac=String(info.client_mac_address||'').toUpperCase();" +
                "if(selfMac===target){done(false,'Safety stop: this is the phone currently administering the router.');return;}" +
                "var list=String(info.wifi_mac_black_list||'').split(';').filter(Boolean).map(function(x){return x.toUpperCase();});" +
                "if(list.indexOf(target)>=0){done(true,'This MAC is already in the router blacklist.');return;}" +
                "if(list.length>=10){done(false,'The Pocket WiFi blacklist is full (10 entries).');return;}" +
                "list.unshift(target);var hosts=String(info.wifi_hostname_black_list||'').split(';').filter(Boolean);hosts.unshift('Blocked by WiFi Guard');" +
                "setter({ACL_mode:'2',macFilteringMode:'2',wifi_mac_black_list:list.join(';'),wifi_hostname_black_list:hosts.join(';')});" +
                "}catch(e){done(false,String(e));}}" +
                "function fallback(){" +
                "fetch('/goform/goform_get_cmd_process?cmd=ACL_mode,wifi_mac_black_list,wifi_hostname_black_list,client_mac_address,loginfo&multi_data=1&_='+(Date.now()),{credentials:'include'})" +
                ".then(function(r){return r.json();}).then(function(info){" +
                "if(info.loginfo&&info.loginfo!=='ok'){done(false,'Router login expired. Log in and try again.');return;}" +
                "apply(info,function(p){p.goformId='WIFI_MAC_FILTER';p.isTest='false';" +
                "var token=(document.querySelector('[name=CSRFToken]')||{}).value;if(token)p.CSRFToken=token;" +
                "fetch('/goform/goform_set_cmd_process',{method:'POST',credentials:'include',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest'},body:new URLSearchParams(p).toString()})" +
                ".then(function(r){return r.json();}).then(function(x){done(x.result==='success'||x.result==='0',x.result==='success'||x.result==='0'?'Router confirmed the MAC was blocked.':'Router rejected the rule: '+String(x.result));})" +
                ".catch(function(e){done(false,'Block request failed: '+e);});});})" +
                ".catch(function(e){done(false,'Could not access the 601ZT API: '+e);});}" +
                "try{if(window.require){window.require(['service'],function(service){try{" +
                "var info=service.getMacFilterInfo();apply(info,function(p){service.setMacFilter(p,function(r){done(r&&r.result==='success',r&&r.result==='success'?'Router confirmed the MAC was blocked.':'Router rejected the MAC filter change.');},function(){done(false,'Router rejected the MAC filter change.');});});" +
                "}catch(e){fallback();}},function(){fallback();});}else{fallback();}}catch(e){fallback();}" +
                "})();";
        webView.evaluateJavascript(script, null);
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
        public void saveTraffic(String stationJson, String totalsJson) {
            runOnUiThread(() -> {
                try {
                    if (stationJson == null || totalsJson == null || stationJson.length() > 262144 || totalsJson.length() > 65536) {
                        throw new IllegalArgumentException("Router response was too large");
                    }
                    JSONArray stations = new JSONArray(stationJson);
                    JSONObject totalsIn = new JSONObject(totalsJson);
                    JSONArray clients = new JSONArray();
                    JSONArray clientStats = new JSONArray();
                    boolean perDeviceUsage = false;
                    String[] counterKeys = {"rx_bytes", "tx_bytes", "download_bytes", "upload_bytes", "realtime_rx_bytes", "realtime_tx_bytes", "rx_rate", "tx_rate", "download_speed", "upload_speed"};
                    for (int i = 0; i < stations.length(); i++) {
                        JSONObject item = stations.optJSONObject(i);
                        if (item == null) continue;
                        String mac = item.optString("mac_addr", item.optString("mac", "")).toUpperCase();
                        if (!mac.matches("([0-9A-F]{2}:){5}[0-9A-F]{2}")) continue;
                        JSONObject client = new JSONObject();
                        client.put("mac", mac);
                        client.put("ip", item.optString("ip_addr", item.optString("ip", "")));
                        client.put("name", item.optString("hostname", "Connected device"));
                        clients.put(client);

                        JSONObject safeStats = new JSONObject();
                        safeStats.put("mac", mac);
                        safeStats.put("connect_time", item.optString("connect_time", item.optString("ctime", "")));
                        for (String key : counterKeys) {
                            if (item.has(key) && !item.optString(key, "").isEmpty()) {
                                safeStats.put(key, item.optString(key));
                                perDeviceUsage = true;
                            }
                        }
                        clientStats.put(safeStats);
                    }
                    String[] totalKeys = {"monthly_tx_bytes", "monthly_rx_bytes", "realtime_tx_thrpt", "realtime_rx_thrpt", "realtime_tx_bytes", "realtime_rx_bytes", "realtime_time", "data_volume_limit_switch", "data_volume_limit_size", "data_volume_limit_unit"};
                    JSONObject totals = new JSONObject();
                    for (String key : totalKeys) totals.put(key, totalsIn.optString(key, ""));

                    getSharedPreferences("wifi_guard_router", MODE_PRIVATE).edit()
                            .putString("clients", clients.toString())
                            .putString("clientStats", clientStats.toString())
                            .putString("routerStats", totals.toString())
                            .putBoolean("perDeviceUsageSupported", perDeviceUsage)
                            .putLong("importedAt", System.currentTimeMillis())
                            .putLong("trafficAt", System.currentTimeMillis())
                            .apply();
                    status.setText("Traffic synced. Router reports " + clients.length() + " clients. Per-device byte counters: " + (perDeviceUsage ? "YES" : "NO"));
                    Toast.makeText(RouterAdminActivity.this, "Router traffic synced", Toast.LENGTH_LONG).show();
                } catch (Exception e) {
                    status.setText("Traffic sync failed: " + e.getMessage());
                }
            });
        }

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
        public void dataLimitResult(boolean ok, int limitMB, int threshold, String message) {
            runOnUiThread(() -> {
                if (ok) {
                    getSharedPreferences("wifi_guard_router", MODE_PRIVATE).edit()
                            .putInt("totalLimitMB", limitMB)
                            .putInt("totalLimitAlertPercent", threshold)
                            .putLong("totalLimitUpdatedAt", System.currentTimeMillis()).apply();
                    status.setText("TOTAL DATA PLAN ACTIVE: " + limitMB + " MB — " + message);
                    routerActionButton.setText("TOTAL DATA PLAN SAVED ON ROUTER");
                    Toast.makeText(RouterAdminActivity.this, "Pocket WiFi saved the total data plan", Toast.LENGTH_LONG).show();
                } else {
                    status.setText("DATA PLAN NOT APPLIED: " + message);
                    routerActionButton.setEnabled(true);
                    Toast.makeText(RouterAdminActivity.this, message, Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void speedLimitResult(boolean ok, String ip, int downKbps, int upKbps, String message) {
            runOnUiThread(() -> {
                if (ok) {
                    status.setText("SPEED CAP ACTIVE: " + ip + " — " + message);
                    routerActionButton.setText("SPEED CAP ACTIVE ON ROUTER");
                    Toast.makeText(RouterAdminActivity.this, "Pocket WiFi confirmed speed cap", Toast.LENGTH_LONG).show();
                } else {
                    status.setText("SPEED CAP NOT APPLIED: " + message);
                    routerActionButton.setEnabled(true);
                    Toast.makeText(RouterAdminActivity.this, message, Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void unblockResult(boolean ok, String mac, String message) {
            runOnUiThread(() -> {
                if (ok) {
                    java.util.Set<String> existing = getSharedPreferences("wifi_guard_router", MODE_PRIVATE)
                            .getStringSet("blockedMacs", java.util.Collections.emptySet());
                    java.util.Set<String> updated = new java.util.HashSet<>(existing);
                    updated.remove(mac.toUpperCase());
                    getSharedPreferences("wifi_guard_router", MODE_PRIVATE).edit()
                            .putStringSet("blockedMacs", updated).apply();
                    status.setText("UNBLOCKED: " + mac + " — " + message);
                    routerActionButton.setText("UNBLOCKED ON ROUTER");
                    Toast.makeText(RouterAdminActivity.this, "Pocket WiFi confirmed unblock for " + mac, Toast.LENGTH_LONG).show();
                } else {
                    status.setText("NOT UNBLOCKED: " + message);
                    routerActionButton.setEnabled(true);
                    Toast.makeText(RouterAdminActivity.this, message, Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void actionResult(boolean ok, String mac, String message) {
            runOnUiThread(() -> {
                if (ok) {
                    java.util.Set<String> existing = getSharedPreferences("wifi_guard_router", MODE_PRIVATE)
                            .getStringSet("blockedMacs", java.util.Collections.emptySet());
                    java.util.Set<String> updated = new java.util.HashSet<>(existing);
                    updated.add(mac.toUpperCase());
                    getSharedPreferences("wifi_guard_router", MODE_PRIVATE).edit()
                            .putStringSet("blockedMacs", updated).apply();
                    status.setText("BLOCKED: " + mac + " — " + message);
                    routerActionButton.setText("BLOCKED ON ROUTER");
                    Toast.makeText(RouterAdminActivity.this, "Pocket WiFi confirmed block for " + mac, Toast.LENGTH_LONG).show();
                } else {
                    status.setText("NOT BLOCKED: " + message);
                    routerActionButton.setEnabled(true);
                    Toast.makeText(RouterAdminActivity.this, message, Toast.LENGTH_LONG).show();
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
