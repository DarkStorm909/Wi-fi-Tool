const STORAGE_KEY = 'wifi_guard_standalone_v1';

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
  { prefix: '00:1A:2B', hostname: 'kali-laptop', name: 'Suspicious Linux Host', type: 'laptop' },
  { prefix: '44:65:0D', hostname: 'amazon-echo-9b', name: 'Unknown Smart Speaker', type: 'iot' },
];

function createDefaultState() {
  const now = Date.now();
  const minsAgo = (m) => new Date(now - m * 60_000).toISOString();
  return {
    settings: {
      mode: 'demo',
      autoBlockUnknown: false,
      blockingMethod: 'arp_isolation',
      subnet: '192.168.1.0/24',
      gateway: '192.168.1.1',
      networkName: 'Home_WiFi_5G',
      scanIntervalSec: 15,
    },
    devices: [
      {
        mac: 'B0:4E:26:1A:8C:01',
        ip: '192.168.1.1',
        hostname: 'tplink-gateway',
        name: 'Main WiFi Router',
        vendor: 'TP-Link Technologies',
        type: 'router',
        status: 'trusted',
        online: true,
        signal: 100,
        bandwidthMbps: 4.2,
        firstSeen: minsAgo(4320),
        lastSeen: minsAgo(0),
        isGateway: true,
        notes: 'Primary home gateway',
      },
      {
        mac: 'A4:83:E7:2F:91:44',
        ip: '192.168.1.12',
        hostname: 'MacBook-Pro.local',
        name: 'Work MacBook Pro',
        vendor: 'Apple, Inc.',
        type: 'laptop',
        status: 'trusted',
        online: true,
        signal: 92,
        bandwidthMbps: 38.5,
        firstSeen: minsAgo(2880),
        lastSeen: minsAgo(0),
        notes: '',
      },
      {
        mac: 'F0:18:98:4B:33:C2',
        ip: '192.168.1.18',
        hostname: 'iPhone-15-Pro',
        name: 'My Phone',
        vendor: 'Apple, Inc.',
        type: 'phone',
        status: 'trusted',
        online: true,
        signal: 88,
        bandwidthMbps: 12.1,
        firstSeen: minsAgo(2100),
        lastSeen: minsAgo(0),
        notes: '',
      },
      {
        mac: '8C:79:F5:90:12:AB',
        ip: '192.168.1.24',
        hostname: 'Samsung-QLED-TV',
        name: 'Living Room Smart TV',
        vendor: 'Samsung Electronics',
        type: 'tv',
        status: 'trusted',
        online: true,
        signal: 79,
        bandwidthMbps: 24.8,
        firstSeen: minsAgo(1500),
        lastSeen: minsAgo(0),
        notes: '',
      },
      {
        mac: '58:CB:52:8E:41:F0',
        ip: '192.168.1.104',
        hostname: 'android-9f3a2c',
        name: 'Unknown Android Device',
        vendor: 'Xiaomi Communications',
        type: 'unknown',
        status: 'unknown',
        online: true,
        signal: 64,
        bandwidthMbps: 19.3,
        firstSeen: minsAgo(4),
        lastSeen: minsAgo(0),
        notes: 'Unrecognized device joined recently',
      },
    ],
    logs: [
      {
        id: 'log-init-2',
        timestamp: minsAgo(4),
        type: 'alert',
        mac: '58:CB:52:8E:41:F0',
        ip: '192.168.1.104',
        message: 'Unknown device detected: android-9f3a2c (Xiaomi Communications)',
      },
      {
        id: 'log-init-1',
        timestamp: minsAgo(30),
        type: 'system',
        message: 'WiFi Guard mobile protection ready',
      },
    ],
  };
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const fresh = createDefaultState();
  saveLocal(fresh);
  return fresh;
}

function saveLocal(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

function computeStats(devices) {
  const total = devices.length;
  const online = devices.filter((d) => d.online && d.status !== 'blocked').length;
  const trusted = devices.filter((d) => d.status === 'trusted').length;
  const unknown = devices.filter((d) => d.status === 'unknown').length;
  const blocked = devices.filter((d) => d.status === 'blocked').length;
  const totalBandwidthMbps = Number(
    devices
      .filter((d) => d.online && d.status !== 'blocked')
      .reduce((sum, d) => sum + (d.bandwidthMbps || 0), 0)
      .toFixed(1)
  );
  return { total, online, trusted, unknown, blocked, totalBandwidthMbps };
}

function addLocalLog(data, entry) {
  data.logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (data.logs.length > 200) data.logs = data.logs.slice(0, 200);
}

const isNativeApp =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:' ||
    window.Capacitor?.isNativePlatform?.());

let useStandalone = Boolean(isNativeApp);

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
            hostname: 'Android Device',
            platform: 'android',
            localIp: '192.168.1.18',
            isRoot: false,
          },
        };
      }
    ),

  scan: () =>
    withFallback(
      () => request('/api/scan', { method: 'POST' }),
      () => {
        const data = loadLocal();
        const now = new Date().toISOString();
        for (const d of data.devices) {
          if (d.online && d.status !== 'blocked') {
            d.lastSeen = now;
            d.bandwidthMbps = Number(
              Math.max(0.2, (d.bandwidthMbps || 5) + (Math.random() - 0.5) * 4).toFixed(1)
            );
          }
        }
        addLocalLog(data, {
          type: 'scan',
          message: `Network scan completed — ${data.devices.filter((d) => d.online).length} active devices`,
        });
        saveLocal(data);
        return { devices: data.devices, logs: data.logs, stats: computeStats(data.devices) };
      }
    ),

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
          signal: 50 + Math.floor(Math.random() * 40),
          bandwidthMbps: autoBlocked ? 0 : Number((3 + Math.random() * 22).toFixed(1)),
          firstSeen: now,
          lastSeen: now,
          notes: autoBlocked ? 'Auto-blocked by WiFi Guard Shield' : 'Detected joining WiFi',
        };
        addLocalLog(data, {
          type: autoBlocked ? 'autoblock' : 'alert',
          mac,
          ip,
          message: autoBlocked
            ? `Shield auto-blocked unknown device: ${device.name} (${mac})`
            : `Unknown device joined WiFi: ${device.name} (${ip})`,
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
        device.bandwidthMbps = 0;
        addLocalLog(data, { type: 'block', mac, ip: device.ip, message: `Blocked ${device.name} (${mac})` });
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
        device.bandwidthMbps = Number((2 + Math.random() * 8).toFixed(1));
        addLocalLog(data, { type: 'unblock', mac, ip: device.ip, message: `Unblocked ${device.name} (${mac})` });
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
        addLocalLog(data, { type: 'trust', mac, ip: device.ip, message: `Trusted ${device.name} (${mac})` });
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
          d.bandwidthMbps = 0;
        }
        if (unknowns.length) {
          addLocalLog(data, { type: 'block', message: `Bulk action: blocked ${unknowns.length} unknown device(s)` });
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
        if (patch.autoBlockUnknown !== undefined) {
          addLocalLog(data, {
            type: 'system',
            message: `Auto-Block Unknown Devices ${patch.autoBlockUnknown ? 'ENABLED' : 'DISABLED'}`,
          });
        }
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
        const fresh = createDefaultState();
        saveLocal(fresh);
        return { ...fresh, stats: computeStats(fresh.devices) };
      }
    ),
};
