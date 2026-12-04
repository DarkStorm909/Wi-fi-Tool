package com.wifiguard.app;

import android.content.Context;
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
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

@CapacitorPlugin(name = "WifiScanner")
public class WifiScannerPlugin extends Plugin {

    private static final int[] PROBE_PORTS = {80, 443, 53, 445, 22, 8080, 62078, 5555};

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

                ExecutorService pool = Executors.newFixedThreadPool(64);
                List<Callable<JSObject>> tasks = new ArrayList<>();

                for (int i = 1; i <= 254; i++) {
                    final String hostIp = prefix + i;
                    tasks.add(() -> probeHost(hostIp, localIp, gatewayIp));
                }

                List<Future<JSObject>> futures = pool.invokeAll(tasks);
                pool.shutdown();

                Map<String, String> arpMap = readArpTable();
                JSArray devices = new JSArray();

                for (Future<JSObject> f : futures) {
                    try {
                        JSObject dev = f.get();
                        if (dev != null) {
                            String ip = dev.getString("ip");
                            if (arpMap.containsKey(ip)) {
                                dev.put("mac", arpMap.get(ip));
                            }
                            devices.put(dev);
                        }
                    } catch (Exception ignored) {
                    }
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

        if (!reachable) {
            try {
                InetAddress addr = InetAddress.getByName(ip);
                if (addr.isReachable(350)) {
                    reachable = true;
                }
            } catch (Exception ignored) {
            }
        }

        if (!reachable) {
            for (int port : PROBE_PORTS) {
                try (Socket socket = new Socket()) {
                    socket.connect(new InetSocketAddress(ip, port), 180);
                    reachable = true;
                    break;
                } catch (Exception ignored) {
                }
            }
        }

        if (!reachable) {
            return null;
        }

        String hostname = ip;
        try {
            InetAddress addr = InetAddress.getByName(ip);
            String canonical = addr.getCanonicalHostName();
            if (canonical != null && !canonical.isEmpty()) {
                hostname = canonical;
            }
        } catch (Exception ignored) {
        }

        JSObject dev = new JSObject();
        dev.put("ip", ip);
        dev.put("hostname", hostname);
        dev.put("isSelf", isSelf);
        dev.put("isGateway", isGateway);
        dev.put("online", true);
        return dev;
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

    private Map<String, String> readArpTable() {
        Map<String, String> map = new HashMap<>();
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
