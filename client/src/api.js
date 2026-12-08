const STORAGE_KEY = 'wifi_guard_native_v4_router';

const OUI_VENDORS = {
  'A4:83:E7': 'Apple, Inc.',
  'F0:18:98': 'Apple, Inc.',
  '3C:22:FB': 'Apple, Inc.',
  '8C:79:F5': 'Samsung Electronics',
  'D0:22:BE': 'Samsung Electronics',
  '58:CB:52': 'Xiaomi Communications',
  'B0:4E:26': 'TP-Link Technologies',
  'C8:63:F1': 'Sony Interactive Entertainment',
  'DC:A6:32': 'Raspberry Pi Trading',
  '30:AE:A4': 'Espressif Inc. (IoT)',
  '44:65:0D': 'Amazon Technologies',
  '00:1A:2B': 'Intel Corporate',
  '94:E9:79': 'Huawei Technologies',
  'E8:9F:80': 'Dell Inc.',
};

const INTRUDER_PROFILES = [
  { prefix: '94:E9:79', hostname: 'HUAWEI-P40-Lite', name: 'Unknown Huawei Phone', type: 'phone' },
  { prefix: '30:AE:A4', hostname: 'esp32-cam-04', name: 'Unknown IoT Camera', type: 'iot' },
  { prefix: 'E8:9F:80', hostname: 'DESKTOP-7K2M9Q', name: 'Unknown Windows PC', type: 'laptop' },
  { prefix: 'D0:22:BE', hostname: 'Galaxy-A54', name: 'Unknown Galaxy Phone', type: 'phone' },
];

function getNativeScanner() {
  return typeof window !== 'undefined' ? window.Capacitor?.Plugins?.WifiScanner : null;
}

export function isAndroidNative() {
  return Boolean(getNativeScanner());
}

function lookupVendor(mac) {
  if (!mac || mac.startsWith('IP:')) return 'Local Network Device';
  const prefix = mac.toUpperCase().slice(0, 8);
  return OUI_VENDORS[prefix] || 'WiFi Device';
}

function createEmptyLiveState() {
  return {
    settings: {
      mode: 'live',
      autoBlockUnknown: false,
      blockingMethod: 'router_mac_filter',
      subnet: 'Detecting...',
      gateway: '192.168.128.1',
      networkName: 'Pocket WiFi 601ZT',
      scanIntervalSec: 15,
      deviceSource: 'router',
    },
    routerImport: null,
    devices: [],
    logs: [
      {
        id: 'log-init-live',
        timestamp: new Date().toISOString(),
        type: 'system',
        message: 'Router mode ready — import the authoritative client list from your Pocket WiFi.',
      },
    ],
  };
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const fresh = createEmptyLiveState();
  saveLocal(fresh);
  return fresh;
}

function saveLocal(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

function numeric(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function firstNumeric(object, keys) {
  for (const key of keys) {
    const value = numeric(object?.[key]);
    if (value !== null) return value;
  }
  return null;
}

function computeStats(devices) {
  const total = devices.length;
  const online = devices.filter((d) => d.online && d.status !== 'blocked').length;
  const trusted = devices.filter((d) => d.status === 'trusted').length;
  const unknown = devices.filter((d) => d.status === 'unknown').length;
  const blocked = devices.filter((d) => d.status === 'blocked').length;
  const totalBandwidthKBps = Number(
    devices
      .filter((d) => d.online && d.status !== 'blocked')
      .reduce((sum, d) => sum + (d.bandwidthKBps || 0), 0)
      .toFixed(1)
  );
  return { total, online, trusted, unknown, blocked, totalBandwidthKBps };
}

function addLocalLog(data, entry) {
  data.logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (data.logs.length > 200) data.logs = data.logs.slice(0, 200);
}

let useStandalone = isAndroidNative();

async function request(url, options = {}) {
  if (useStandalone) throw new Error('STANDALONE_MODE');
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

async function withFallback(serverFn, localFn) {
  if (useStandalone) return localFn();
  try {
    return await serverFn();
  } catch (err) {
    if (err.message === 'STANDALONE_MODE' || err.name === 'TypeError') {
      useStandalone = true;
      return localFn();
    }
    throw err;
  }
}

export const api = {
  getState: () =>
    withFallback(
      () => request('/api/state'),
      () => {
        const data = loadLocal();
        return {
          ...data,
          stats: computeStats(data.devices),
          systemInfo: {
            hostname: 'Android Phone',
            platform: 'android',
            localIp: data.localIp || 'Scanning...',
            isRoot: false,
          },
        };
      }
    ),

  scan: () =>
    withFallback(
      () => request('/api/scan', { method: 'POST' }),
      async () => {
        const data = loadLocal();
        const scanner = getNativeScanner();
        const now = new Date().toISOString();

        if (scanner && data.settings.mode === 'live') {
          const scanResult = await scanner.scanNetwork();
          const foundDevices = scanResult.devices || [];
          data.localIp = scanResult.localIp;
          data.settings.gateway = scanResult.gatewayIp || data.settings.gateway;
          data.settings.subnet = scanResult.subnet || data.settings.subnet;

          const seenKeys = new Set();

          for (const found of foundDevices) {
            const mac = found.mac || `IP:${found.ip}`;
            seenKeys.add(mac);
            seenKeys.add(found.ip);

            const existing = data.devices.find((d) => d.mac === mac || d.ip === found.ip);
            if (existing) {
              existing.ip = found.ip;
              if (found.mac) existing.mac = found.mac;
              existing.online = existing.status !== 'blocked';
              existing.lastSeen = now;
              existing.isGateway = Boolean(found.isGateway);
              if (found.hostname && found.hostname !== found.ip) {
                existing.hostname = found.hostname;
              }
            } else {
              const isTrustedDefault = Boolean(found.isGateway || found.isSelf);
              const autoBlock = !isTrustedDefault && Boolean(data.settings.autoBlockUnknown);
              const status = isTrustedDefault ? 'trusted' : autoBlock ? 'blocked' : 'unknown';

              const defaultName = found.isGateway
                ? 'WiFi Router (Gateway)'
                : found.isSelf
                ? 'This Android Phone'
                : found.hostname && found.hostname !== found.ip
                ? found.hostname
                : `Device (${found.ip})`;

              const newDev = {
                mac,
                ip: found.ip,
                hostname: found.hostname || found.ip,
                name: defaultName,
                vendor: found.isSelf ? 'This Device' : lookupVendor(mac),
                type: found.isGateway ? 'router' : found.isSelf ? 'phone' : 'unknown',
                status,
                online: !autoBlock,
                signal: found.isSelf || found.isGateway ? 100 : 85,
                bandwidthKBps: null,
                firstSeen: now,
                lastSeen: now,
                isGateway: Boolean(found.isGateway),
                notes: found.isSelf ? 'Your phone' : '',
              };

              data.devices.push(newDev);
              if (!isTrustedDefault) {
                addLocalLog(data, {
                  type: autoBlock ? 'autoblock' : 'alert',
                  mac,
                  ip: found.ip,
                  message: autoBlock
                    ? `Auto-blocked unknown device: ${defaultName} (${found.ip})`
                    : `Real device discovered on WiFi: ${defaultName} (${found.ip})`,
                });
              }
            }
          }

          for (const d of data.devices) {
            if (!seenKeys.has(d.mac) && !seenKeys.has(d.ip)) {
              d.online = false;
            }
          }

          // Sort: gateway first, then unknown, then trusted, then blocked
          const order = { unknown: 1, trusted: 2, blocked: 3 };
          data.devices.sort((a, b) => {
            if (a.isGateway) return -1;
            if (b.isGateway) return 1;
            return (order[a.status] || 9) - (order[b.status] || 9);
          });

          addLocalLog(data, {
            type: 'scan',
            message: `Real WiFi scan finished on ${data.settings.subnet} — ${foundDevices.length} active device(s) found`,
          });
          saveLocal(data);

          return {
            devices: data.devices,
            logs: data.logs,
            settings: data.settings,
            stats: computeStats(data.devices),
          };
        }

        addLocalLog(data, {
          type: 'scan',
          message: `Scan completed — ${data.devices.filter((d) => d.online).length} active device(s)`,
        });
        saveLocal(data);
        return { devices: data.devices, logs: data.logs, stats: computeStats(data.devices) };
      }
    ),

  openRouterConsole: async () => {
    const scanner = getNativeScanner();
    if (!scanner) throw new Error('Router Console is available in the Android app');
    const data = loadLocal();
    return scanner.openRouterConsole({ gateway: data.settings.gateway || '192.168.128.1' });
  },

  blockOnRouter: async (mac) => {
    const scanner = getNativeScanner();
    if (!scanner) throw new Error('Direct router blocking is available in the Android app');
    const data = loadLocal();
    const device = data.devices.find((item) => item.mac === mac);
    if (device?.status === 'trusted') {
      throw new Error('Secured devices cannot be blocked. Remove it from Secured Devices first.');
    }
    return scanner.openRouterConsole({
      gateway: data.settings.gateway || '192.168.128.1',
      action: 'block',
      mac,
    });
  },

  unblockOnRouter: async (mac) => {
    const scanner = getNativeScanner();
    if (!scanner) throw new Error('Direct router unblocking is available in the Android app');
    const data = loadLocal();
    return scanner.openRouterConsole({
      gateway: data.settings.gateway || '192.168.128.1',
      action: 'unblock',
      mac,
    });
  },

  setTotalDataLimit: async (totalLimitMB, alertPercent = 90) => {
    const scanner = getNativeScanner();
    if (!scanner) throw new Error('Router data plans are available in the Android app');
    const mb = Math.round(Number(totalLimitMB));
    const threshold = Math.round(Number(alertPercent));
    if (!(mb > 0)) throw new Error('Total data plan must be greater than zero MB');
    if (threshold < 1 || threshold > 100) throw new Error('Alert percentage must be from 1 to 100');
    const data = loadLocal();
    data.settings.totalLimitMB = mb;
    data.settings.totalLimitAlertPercent = threshold;
    saveLocal(data);
    return scanner.openRouterConsole({
      gateway: data.settings.gateway || '192.168.128.1',
      action: 'dataLimit',
      totalLimitMB: mb,
      alertPercent: threshold,
    });
  },

  setSpeedLimit: async (device, downloadKBps, uploadKBps) => {
    const scanner = getNativeScanner();
    if (!scanner) throw new Error('Router speed limiting is available in the Android app');
    if (!device?.ip) throw new Error('This device has no router-reported IP address');
    const down = Number(downloadKBps);
    const up = Number(uploadKBps);
    if (!(down > 0) || !(up > 0)) throw new Error('Download and upload limits must both be greater than zero');
    const data = loadLocal();
    return scanner.openRouterConsole({
      gateway: data.settings.gateway || '192.168.128.1',
      action: 'limit',
      ip: device.ip,
      // The 601ZT API uses kilobits/s; the UI uses kilobytes/s.
      downloadKbps: Math.round(down * 8),
      uploadKbps: Math.round(up * 8),
    });
  },

  importRouterClients: async () => {
    const scanner = getNativeScanner();
    if (!scanner) throw new Error('Router import is available in the Android app');
    const result = await scanner.getRouterClients();
    if (!result.importedAt) {
      throw new Error('No router list imported yet. Open Router Console, visit Connected Devices, then tap IMPORT VISIBLE CLIENTS.');
    }

    const data = loadLocal();
    const now = new Date(result.importedAt).toISOString();
    const previousByMac = new Map(data.devices.map((device) => [device.mac, device]));
    const blockedMacs = new Set((result.blockedMacs || []).map((mac) => String(mac).toUpperCase()));
    const statsByMac = new Map((result.clientStats || []).map((item) => [String(item.mac || '').toUpperCase(), item]));
    data.devices = (result.clients || []).map((client) => {
      const mac = String(client.mac || '').toUpperCase();
      const previous = previousByMac.get(mac);
      const routerBlocked = blockedMacs.has(mac);
      const liveStats = statsByMac.get(mac) || {};
      const rxBytes = firstNumeric(liveStats, ['rx_bytes', 'download_bytes', 'realtime_rx_bytes']);
      const txBytes = firstNumeric(liveStats, ['tx_bytes', 'upload_bytes', 'realtime_tx_bytes']);
      const rxRate = firstNumeric(liveStats, ['rx_rate', 'download_speed']);
      const txRate = firstNumeric(liveStats, ['tx_rate', 'upload_speed']);
      const usageBytes = rxBytes !== null || txBytes !== null ? (rxBytes || 0) + (txBytes || 0) : null;
      const today = new Date().toISOString().slice(0, 10);
      const dailyUsageBaselineBytes = usageBytes === null
        ? null
        : previous?.dailyUsageDate === today && previous?.dailyUsageBaselineBytes !== null
        ? Math.min(previous.dailyUsageBaselineBytes, usageBytes)
        : usageBytes;
      const dailyUsedBytes = usageBytes === null ? null : Math.max(0, usageBytes - dailyUsageBaselineBytes);
      const dailyLimitMB = previous?.dailyLimitMB || null;
      return {
        mac,
        ip: client.ip || '',
        hostname: client.name || client.ip || 'Connected device',
        name: previous?.name || client.name || `Device ${mac.slice(-5)}`,
        vendor: lookupVendor(mac),
        type: previous?.type || 'unknown',
        status: routerBlocked ? 'blocked' : previous?.status === 'trusted' ? 'trusted' : 'unknown',
        online: !routerBlocked,
        signal: null,
        bandwidthKBps: rxRate !== null || txRate !== null ? Number((((rxRate || 0) + (txRate || 0)) / 1024).toFixed(1)) : null,
        downloadKBps: rxRate !== null ? Number((rxRate / 1024).toFixed(1)) : null,
        uploadKBps: txRate !== null ? Number((txRate / 1024).toFixed(1)) : null,
        usageBytes,
        dailyUsageDate: today,
        dailyUsageBaselineBytes,
        dailyUsedBytes,
        dailyLimitMB,
        quotaExceeded: dailyUsedBytes !== null && dailyLimitMB ? dailyUsedBytes >= dailyLimitMB * 1024 * 1024 : false,
        downloadLimitKBps: previous?.downloadLimitKBps || null,
        uploadLimitKBps: previous?.uploadLimitKBps || null,
        connectionSeconds: firstNumeric(liveStats, ['connect_time']),
        firstSeen: previous?.firstSeen || now,
        lastSeen: now,
        isGateway: false,
        routerVerified: true,
        notes: previous?.notes || 'Verified by Pocket WiFi Connected Devices page',
      };
    });
    const connectedCount = data.devices.filter((device) => device.online).length;
    for (const mac of blockedMacs) {
      if (data.devices.some((device) => device.mac === mac)) continue;
      const previous = previousByMac.get(mac);
      if (previous) {
        data.devices.push({ ...previous, status: 'blocked', online: false, routerVerified: true });
      }
    }
    data.routerImport = {
      importedAt: result.importedAt,
      pageTitle: result.pageTitle || 'Pocket WiFi 601ZT',
      source: result.source,
      count: connectedCount,
    };
    const rawRouterStats = result.routerStats || {};
    const monthlyRx = numeric(rawRouterStats.monthly_rx_bytes);
    const monthlyTx = numeric(rawRouterStats.monthly_tx_bytes);
    const realtimeRx = numeric(rawRouterStats.realtime_rx_thrpt);
    const realtimeTx = numeric(rawRouterStats.realtime_tx_thrpt);
    data.routerTraffic = {
      syncedAt: result.trafficAt || 0,
      monthlyDownloadBytes: monthlyRx,
      monthlyUploadBytes: monthlyTx,
      totalMonthlyBytes: monthlyRx !== null || monthlyTx !== null ? (monthlyRx || 0) + (monthlyTx || 0) : null,
      downloadKBps: realtimeRx !== null ? Number((realtimeRx / 1024).toFixed(1)) : null,
      uploadKBps: realtimeTx !== null ? Number((realtimeTx / 1024).toFixed(1)) : null,
      perDeviceUsageSupported: Boolean(result.perDeviceUsageSupported),
    };
    data.settings.deviceSource = 'router';
    addLocalLog(data, {
      type: 'scan',
      message: `Imported ${data.devices.length} connected client(s) directly from the Pocket WiFi admin page`,
    });
    saveLocal(data);
    return {
      devices: data.devices,
      logs: data.logs,
      settings: data.settings,
      routerImport: data.routerImport,
      routerTraffic: data.routerTraffic,
      stats: computeStats(data.devices),
    };
  },

  simulateIntruder: () =>
    withFallback(
      () => request('/api/simulate-intruder', { method: 'POST' }),
      () => {
        const data = loadLocal();
        const profile = INTRUDER_PROFILES[Math.floor(Math.random() * INTRUDER_PROFILES.length)];
        const suffix = Array.from({ length: 3 }, () =>
          Math.floor(Math.random() * 256).toString(16).padStart(2, '0').toUpperCase()
        ).join(':');
        const mac = `${profile.prefix}:${suffix}`;
        const ip = `192.168.1.${100 + Math.floor(Math.random() * 140)}`;
        const now = new Date().toISOString();
        const autoBlocked = Boolean(data.settings.autoBlockUnknown);
        const device = {
          mac,
          ip,
          hostname: profile.hostname,
          name: profile.name,
          vendor: OUI_VENDORS[profile.prefix] || 'Unknown Vendor',
          type: profile.type,
          status: autoBlocked ? 'blocked' : 'unknown',
          online: !autoBlocked,
          signal: 70,
          bandwidthKBps: null,
          firstSeen: now,
          lastSeen: now,
          notes: autoBlocked ? 'Auto-blocked by Shield' : 'Simulated intruder',
        };
        addLocalLog(data, {
          type: autoBlocked ? 'autoblock' : 'alert',
          mac,
          ip,
          message: autoBlocked
            ? `Shield auto-blocked: ${device.name} (${mac})`
            : `Unknown device joined: ${device.name} (${ip})`,
        });
        data.devices.unshift(device);
        saveLocal(data);
        return {
          device,
          autoBlocked,
          devices: data.devices,
          logs: data.logs,
          stats: computeStats(data.devices),
        };
      }
    ),

  blockDevice: (mac) =>
    withFallback(
      () => request(`/api/devices/${encodeURIComponent(mac)}/block`, { method: 'POST' }),
      () => {
        const data = loadLocal();
        const device = data.devices.find((d) => d.mac === mac);
        if (!device) throw new Error('Device not found');
        device.status = 'blocked';
        device.online = false;
        addLocalLog(data, {
          type: 'block',
          mac,
          ip: device.ip,
          message: `Marked ${device.name} (${device.ip}) as BLOCKED — use Router Admin to enforce MAC filter`,
        });
        saveLocal(data);
        return { device, devices: data.devices, logs: data.logs, stats: computeStats(data.devices) };
      }
    ),

  unblockDevice: (mac) =>
    withFallback(
      () => request(`/api/devices/${encodeURIComponent(mac)}/unblock`, { method: 'POST' }),
      () => {
        const data = loadLocal();
        const device = data.devices.find((d) => d.mac === mac);
        if (!device) throw new Error('Device not found');
        device.status = 'unknown';
        device.online = true;
        device.lastSeen = new Date().toISOString();
        addLocalLog(data, { type: 'unblock', mac, ip: device.ip, message: `Unblocked ${device.name}` });
        saveLocal(data);
        return { device, devices: data.devices, logs: data.logs, stats: computeStats(data.devices) };
      }
    ),

  trustDevice: (mac) =>
    withFallback(
      () => request(`/api/devices/${encodeURIComponent(mac)}/trust`, { method: 'POST' }),
      () => {
        const data = loadLocal();
        const device = data.devices.find((d) => d.mac === mac);
        if (!device) throw new Error('Device not found');
        device.status = 'trusted';
        device.online = true;
        device.lastSeen = new Date().toISOString();
        addLocalLog(data, { type: 'trust', mac, ip: device.ip, message: `Trusted ${device.name} (${device.ip})` });
        saveLocal(data);
        return { device, devices: data.devices, logs: data.logs, stats: computeStats(data.devices) };
      }
    ),

  blockAllUnknown: () =>
    withFallback(
      () => request('/api/devices/block-all-unknown', { method: 'POST' }),
      () => {
        const data = loadLocal();
        const unknowns = data.devices.filter((d) => d.status === 'unknown' && !d.isGateway);
        for (const d of unknowns) {
          d.status = 'blocked';
          d.online = false;
        }
        if (unknowns.length) {
          addLocalLog(data, { type: 'block', message: `Marked ${unknowns.length} unknown device(s) as BLOCKED` });
        }
        saveLocal(data);
        return { blockedCount: unknowns.length, devices: data.devices, logs: data.logs, stats: computeStats(data.devices) };
      }
    ),

  updateDevice: (mac, payload) =>
    withFallback(
      () =>
        request(`/api/devices/${encodeURIComponent(mac)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),
      () => {
        const data = loadLocal();
        const device = data.devices.find((d) => d.mac === mac);
        if (!device) throw new Error('Device not found');
        Object.assign(device, payload);
        saveLocal(data);
        return { device, devices: data.devices };
      }
    ),

  deleteDevice: (mac) =>
    withFallback(
      () => request(`/api/devices/${encodeURIComponent(mac)}`, { method: 'DELETE' }),
      () => {
        const data = loadLocal();
        data.devices = data.devices.filter((d) => d.mac !== mac);
        addLocalLog(data, { type: 'system', mac, message: `Removed device (${mac})` });
        saveLocal(data);
        return { devices: data.devices, logs: data.logs, stats: computeStats(data.devices) };
      }
    ),

  updateSettings: (patch) =>
    withFallback(
      () =>
        request('/api/settings', {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }),
      () => {
        const data = loadLocal();
        Object.assign(data.settings, patch);
        saveLocal(data);
        return { settings: data.settings, logs: data.logs };
      }
    ),

  clearLogs: () =>
    withFallback(
      () => request('/api/logs', { method: 'DELETE' }),
      () => {
        const data = loadLocal();
        data.logs = [];
        saveLocal(data);
        return { logs: [] };
      }
    ),

  resetDemo: () =>
    withFallback(
      () => request('/api/reset-demo', { method: 'POST' }),
      () => {
        const fresh = createEmptyLiveState();
        saveLocal(fresh);
        return { ...fresh, stats: computeStats(fresh.devices) };
      }
    ),
};
