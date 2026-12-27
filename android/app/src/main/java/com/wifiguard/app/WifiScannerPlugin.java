package com.wifiguard.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.DhcpInfo;
import android.net.wifi.WifiManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.FileReader;
import java.io.InputStreamReader;
import java.net.ConnectException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "WifiScanner")
public class WifiScannerPlugin extends Plugin {

    private static final int[] PROBE_PORTS = {80, 443, 62078, 5353, 8080};

    @PluginMethod
    public void openRouterConsole(PluginCall call) {
        String gateway = call.getString("gateway", "192.168.128.1");
        if (gateway == null || !gateway.matches("^(\\d{1,3}\\.){3}\\d{1,3}$")) {
            call.reject("Invalid router gateway address");
            return;
        }
        Intent intent = new Intent(getContext(), RouterAdminActivity.class);
        intent.putExtra("url", "http://" + gateway + "/");
        String action = call.getString("action", "");
        String mac = call.getString("mac", "");
        if (("block".equals(action) || "unblock".equals(action)) && mac != null
                && mac.toUpperCase().matches("([0-9A-F]{2}:){5}[0-9A-F]{2}")) {
            intent.putExtra("action", action);
            intent.putExtra("mac", mac.toUpperCase());
        } else if ("dataLimit".equals(action)) {
            Integer totalLimitMB = call.getInt("totalLimitMB", 0);
            Integer alertPercent = call.getInt("alertPercent", 90);
            if (totalLimitMB != null && totalLimitMB > 0 && alertPercent != null
                    && alertPercent >= 1 && alertPercent <= 100) {
                intent.putExtra("action", "dataLimit");
                intent.putExtra("totalLimitMB", totalLimitMB);
                intent.putExtra("alertPercent", alertPercent);
            }
        } else if ("limit".equals(action)) {
            String ip = call.getString("ip", "");
            Integer downloadKbps = call.getInt("downloadKbps", 0);
            Integer uploadKbps = call.getInt("uploadKbps", 0);
            if (ip != null && ip.matches("^(\\d{1,3}\\.){3}\\d{1,3}$")
                    && downloadKbps != null && uploadKbps != null
                    && downloadKbps > 0 && uploadKbps > 0) {
                intent.putExtra("action", "limit");
                intent.putExtra("ip", ip);
                intent.putExtra("downloadKbps", downloadKbps);
                intent.putExtra("uploadKbps", uploadKbps);
            }
        }
        getActivity().startActivity(intent);
        JSObject result = new JSObject();
        result.put("opened", true);
        result.put("gateway", gateway);
        call.resolve(result);
    }

    @PluginMethod
    public void getRouterClients(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences("wifi_guard_router", Context.MODE_PRIVATE);
            JSONArray stored = new JSONArray(prefs.getString("clients", "[]"));
            JSArray clients = new JSArray();
            for (int i = 0; i < stored.length(); i++) {
                JSONObject item = stored.optJSONObject(i);
                if (item == null) continue;
                JSObject client = new JSObject();
                client.put("mac", item.optString("mac", ""));
                client.put("ip", item.optString("ip", ""));
                client.put("name", item.optString("name", "Connected device"));
                clients.put(client);
            }
            JSObject result = new JSObject();
            result.put("clients", clients);
            JSArray blockedMacs = new JSArray();
            for (String blocked : prefs.getStringSet("blockedMacs", Collections.emptySet())) {
                blockedMacs.put(blocked);
            }
            result.put("blockedMacs", blockedMacs);

            JSArray clientStats = new JSArray();
            JSONArray statsStored = new JSONArray(prefs.getString("clientStats", "[]"));
            String[] clientStatKeys = {"mac", "connect_time", "rx_bytes", "tx_bytes", "download_bytes", "upload_bytes", "realtime_rx_bytes", "realtime_tx_bytes", "rx_rate", "tx_rate", "download_speed", "upload_speed"};
            for (int i = 0; i < statsStored.length(); i++) {
                JSONObject item = statsStored.optJSONObject(i);
                if (item == null) continue;
                JSObject safe = new JSObject();
                for (String key : clientStatKeys) if (item.has(key)) safe.put(key, item.optString(key, ""));
                clientStats.put(safe);
            }
            result.put("clientStats", clientStats);

            JSONObject totalsStored = new JSONObject(prefs.getString("routerStats", "{}"));
            JSObject routerStats = new JSObject();
            String[] totalKeys = {"monthly_tx_bytes", "monthly_rx_bytes", "realtime_tx_thrpt", "realtime_rx_thrpt", "realtime_tx_bytes", "realtime_rx_bytes", "realtime_time", "data_volume_limit_switch", "data_volume_limit_size", "data_volume_limit_unit"};
            for (String key : totalKeys) routerStats.put(key, totalsStored.optString(key, ""));
            result.put("routerStats", routerStats);
            result.put("perDeviceUsageSupported", prefs.getBoolean("perDeviceUsageSupported", false));
            result.put("trafficAt", prefs.getLong("trafficAt", 0));
            result.put("importedAt", prefs.getLong("importedAt", 0));
            result.put("pageTitle", prefs.getString("pageTitle", ""));
            result.put("pageUrl", prefs.getString("pageUrl", ""));
            result.put("source", "router-admin-page");
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Could not read imported router clients: " + e.getMessage());
        }
    }

    @PluginMethod
    public void scanNetwork(PluginCall call) {
        Executors.newSingleThreadExecutor().execute(() -> {
            try {
                String localIp = getLocalWifiIp();
                String gatewayIp = getGatewayIp(localIp);

                if (localIp == null || localIp.isEmpty()) {
                    call.reject("Not connected to a WiFi network. Please connect to WiFi and try again.");
                    return;
                }

                String prefix = localIp.substring(0, localIp.lastIndexOf('.') + 1);
                String subnet = prefix + "0/24";

                // 1. Probe all 254 hosts in parallel (ICMP ping + TCP RST/open + UDP wake)
                ExecutorService pool = Executors.newFixedThreadPool(64);
                List<Callable<JSObject>> tasks = new ArrayList<>();

                for (int i = 1; i <= 254; i++) {
                    final String hostIp = prefix + i;
                    tasks.add(() -> probeHost(hostIp, localIp, gatewayIp));
                }

                List<Future<JSObject>> futures = pool.invokeAll(tasks);
                pool.shutdown();

                Map<String, JSObject> foundByIp = new LinkedHashMap<>();
                for (Future<JSObject> f : futures) {
                    try {
                        JSObject dev = f.get();
                        if (dev != null) {
                            foundByIp.put(dev.getString("ip"), dev);
                        }
                    } catch (Exception ignored) {
                    }
                }

                // 2. Read neighbor tables (ip neigh + /proc/net/arp) for any extra hosts & MACs
                Map<String, String> neighborMacs = readNeighborTables();
                for (Map.Entry<String, String> entry : neighborMacs.entrySet()) {
                    String ip = entry.getKey();
                    String mac = entry.getValue();
                    if (!ip.startsWith(prefix)) continue;

                    if (foundByIp.containsKey(ip)) {
                        foundByIp.get(ip).put("mac", mac);
                    } else {
                        JSObject dev = new JSObject();
                        dev.put("ip", ip);
                        dev.put("mac", mac);
                        dev.put("hostname", resolveHostname(ip));
                        dev.put("isSelf", ip.equals(localIp));
                        dev.put("isGateway", ip.equals(gatewayIp));
                        dev.put("online", true);
                        foundByIp.put(ip, dev);
                    }
                }

                JSArray devices = new JSArray();
                for (JSObject dev : foundByIp.values()) {
                    devices.put(dev);
                }

                JSObject result = new JSObject();
                result.put("localIp", localIp);
                result.put("gatewayIp", gatewayIp);
                result.put("subnet", subnet);
                result.put("devices", devices);
                call.resolve(result);
            } catch (Exception e) {
                call.reject("WiFi scan failed: " + e.getMessage());
            }
        });
    }

    private JSObject probeHost(String ip, String localIp, String gatewayIp) {
        boolean isSelf = ip.equals(localIp);
        boolean isGateway = ip.equals(gatewayIp);
        boolean reachable = isSelf;

        // Send a tiny UDP packet to trigger ARP resolution in the kernel
        if (!reachable) {
            try (DatagramSocket ds = new DatagramSocket()) {
                byte[] buf = new byte[]{0};
                DatagramPacket dp = new DatagramPacket(buf, buf.length, InetAddress.getByName(ip), 5353);
                ds.send(dp);
            } catch (Exception ignored) {
            }
        }

        // Method 1: Real Android system ping (works on Android/iOS phones & laptops)
        if (!reachable) {
            reachable = systemPing(ip);
        }

        // Method 2: TCP connect — BOTH open port AND "Connection refused" (TCP RST) prove a live device!
        if (!reachable) {
            for (int port : PROBE_PORTS) {
                try (Socket socket = new Socket()) {
                    socket.connect(new InetSocketAddress(ip, port), 220);
                    reachable = true;
                    break;
                } catch (ConnectException refused) {
                    // Only count true TCP RST (ECONNREFUSED), never EHOSTUNREACH / ENETUNREACH
                    String msg = refused.getMessage();
                    if (msg != null && (msg.contains("ECONNREFUSED") || msg.toLowerCase().contains("connection refused"))) {
                        reachable = true;
                        break;
                    }
                } catch (Exception ignored) {
                }
            }
        }

        if (!reachable) {
            return null;
        }

        JSObject dev = new JSObject();
        dev.put("ip", ip);
        dev.put("hostname", resolveHostname(ip));
        dev.put("isSelf", isSelf);
        dev.put("isGateway", isGateway);
        dev.put("online", true);
        return dev;
    }

    private boolean systemPing(String ip) {
        Process process = null;
        try {
            process = new ProcessBuilder("/system/bin/ping", "-c", "1", "-W", "1", ip)
                    .redirectErrorStream(true)
                    .start();
            boolean finished = process.waitFor(1200, TimeUnit.MILLISECONDS);
            return finished && process.exitValue() == 0;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (process != null) {
                process.destroy();
            }
        }
    }

    private String resolveHostname(String ip) {
        try {
            InetAddress addr = InetAddress.getByName(ip);
            String canonical = addr.getCanonicalHostName();
            if (canonical != null && !canonical.isEmpty()) {
                return canonical;
            }
        } catch (Exception ignored) {
        }
        return ip;
    }

    private String getLocalWifiIp() {
        try {
            WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                DhcpInfo dhcp = wm.getDhcpInfo();
                if (dhcp != null && dhcp.ipAddress != 0) {
                    return intToIp(dhcp.ipAddress);
                }
            }
        } catch (Exception ignored) {
        }

        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            for (NetworkInterface nif : Collections.list(interfaces)) {
                if (!nif.isUp() || nif.isLoopback()) continue;
                Enumeration<InetAddress> addrs = nif.getInetAddresses();
                for (InetAddress addr : Collections.list(addrs)) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String getGatewayIp(String localIp) {
        try {
            WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                DhcpInfo dhcp = wm.getDhcpInfo();
                if (dhcp != null && dhcp.gateway != 0) {
                    return intToIp(dhcp.gateway);
                }
            }
        } catch (Exception ignored) {
        }
        if (localIp != null && localIp.contains(".")) {
            return localIp.substring(0, localIp.lastIndexOf('.') + 1) + "1";
        }
        return "192.168.1.1";
    }

    private String intToIp(int ip) {
        return (ip & 0xFF) + "." +
                ((ip >> 8) & 0xFF) + "." +
                ((ip >> 16) & 0xFF) + "." +
                ((ip >> 24) & 0xFF);
    }

    private Map<String, String> readNeighborTables() {
        Map<String, String> map = new HashMap<>();

        // Try `ip neigh show` (works on many Android 10+ devices)
        try {
            Process p = new ProcessBuilder("ip", "neigh", "show").start();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream()))) {
                String line;
                while ((line = br.readLine()) != null) {
                    // Never import stale/failed neighbor-cache entries as connected clients.
                    if (!line.contains("REACHABLE") && !line.contains("DELAY")) continue;
                    String[] parts = line.trim().split("\\s+");
                    if (parts.length >= 5) {
                        String ip = parts[0];
                        for (int i = 1; i < parts.length - 1; i++) {
                            if ("lladdr".equals(parts[i])) {
                                String mac = parts[i + 1].toUpperCase();
                                if (mac.matches("([0-9A-F]{2}:){5}[0-9A-F]{2}")) {
                                    map.put(ip, mac);
                                }
                                break;
                            }
                        }
                    }
                }
            }
            p.destroy();
        } catch (Exception ignored) {
        }

        // Also try /proc/net/arp
        try (BufferedReader br = new BufferedReader(new FileReader("/proc/net/arp"))) {
            String line;
            boolean first = true;
            while ((line = br.readLine()) != null) {
                if (first) {
                    first = false;
                    continue;
                }
                String[] parts = line.trim().split("\\s+");
                if (parts.length >= 4) {
                    String ip = parts[0];
                    String mac = parts[3].toUpperCase();
                    if (!mac.equals("00:00:00:00:00:00") && mac.matches("([0-9A-F]{2}:){5}[0-9A-F]{2}")) {
                        map.put(ip, mac);
                    }
                }
            }
        } catch (Exception ignored) {
        }

        return map;
    }
}
