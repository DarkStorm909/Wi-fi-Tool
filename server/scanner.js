import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

const OUI_VENDORS = {
  'A4:83:E7': 'Apple, Inc.',
  'F0:18:98': 'Apple, Inc.',
  '3C:22:FB': 'Apple, Inc.',
  '8C:79:F5': 'Samsung Electronics',
  'D0:22:BE': 'Samsung Electronics',
  '58:CB:52': 'Xiaomi Communications',
  '64:CC:2E': 'Xiaomi Communications',
  'B0:4E:26': 'TP-Link Technologies',
  'C8:63:F1': 'Sony Interactive Entertainment',
  'DC:A6:32': 'Raspberry Pi Trading',
  '30:AE:A4': 'Espressif Inc. (IoT)',
  '44:65:0D': 'Amazon Technologies',
  'AC:67:84': 'Google, Inc.',
  '00:1A:2B': 'Intel Corporate',
  '94:E9:79': 'Huawei Technologies',
  'E8:9F:80': 'Dell Inc.',
  '2C:F0:5D': 'Micro-Star INTL (MSI)',
  '74:DA:38': 'Edimax Technology',
};

export function lookupVendor(mac) {
  if (!mac) return 'Unknown Vendor';
  const prefix = mac.toUpperCase().replace(/-/g, ':').slice(0, 8);
  return OUI_VENDORS[prefix] || 'Unknown Vendor';
}

export function normalizeMac(mac) {
  return mac.trim().toUpperCase().replace(/-/g, ':');
}

/**
 * Attempts to scan the local network ARP table using `ip neigh` or `arp -a`.
 */
export async function scanRealNetwork() {
  const discovered = [];
  let raw = '';

  try {
    const { stdout } = await execAsync('ip neigh show', { timeout: 5000 });
    raw = stdout;
  } catch {
    try {
      const { stdout } = await execAsync('arp -a', { timeout: 5000 });
      raw = stdout;
    } catch (err) {
      return { devices: [], error: `Unable to read ARP table: ${err.message}` };
    }
  }

  const lines = raw.split('\n').filter(Boolean);
  const ipRegex = /(\d{1,3}(?:\.\d{1,3}){3})/;
  const macRegex = /([0-9a-fA-F]{2}(?:[:-][0-9a-fA-F]{2}){5})/;

  for (const line of lines) {
    const ipMatch = line.match(ipRegex);
    const macMatch = line.match(macRegex);
    if (ipMatch && macMatch) {
      const ip = ipMatch[1];
      const mac = normalizeMac(macMatch[1]);
      if (mac === 'FF:FF:FF:FF:FF:FF' || mac === '00:00:00:00:00:00') continue;
      const isFailed = /FAILED|INCOMPLETE/i.test(line);
      if (isFailed) continue;

      discovered.push({
        ip,
        mac,
        hostname: `host-${ip.split('.').pop()}`,
        vendor: lookupVendor(mac),
        online: true,
        signal: 75 + Math.floor(Math.random() * 20),
        bandwidthMbps: Number((Math.random() * 12).toFixed(1)),
      });
    }
  }

  return { devices: discovered, error: null };
}

const INTRUDER_PROFILES = [
  { prefix: '94:E9:79', hostname: 'HUAWEI-P40-Lite', name: 'Unknown Huawei Phone', type: 'phone' },
  { prefix: '30:AE:A4', hostname: 'esp32-cam-04', name: 'Unknown IoT Camera', type: 'iot' },
  { prefix: 'E8:9F:80', hostname: 'DESKTOP-7K2M9Q', name: 'Unknown Windows PC', type: 'laptop' },
  { prefix: 'D0:22:BE', hostname: 'Galaxy-A54', name: 'Unknown Galaxy Phone', type: 'phone' },
  { prefix: '00:1A:2B', hostname: 'kali-laptop', name: 'Suspicious Linux Host', type: 'laptop' },
  { prefix: '44:65:0D', hostname: 'amazon-echo-9b', name: 'Unknown Smart Speaker', type: 'iot' },
  { prefix: '3C:22:FB', hostname: 'iPad-Guest', name: 'Unknown iPad', type: 'phone' },
];

export function generateSimulatedIntruder(existingDevices) {
  const usedIps = new Set(existingDevices.map((d) => d.ip));
  const usedMacs = new Set(existingDevices.map((d) => d.mac));

  const profile = INTRUDER_PROFILES[Math.floor(Math.random() * INTRUDER_PROFILES.length)];

  let mac = '';
  do {
    const suffix = Array.from({ length: 3 }, () =>
      Math.floor(Math.random() * 256)
        .toString(16)
        .padStart(2, '0')
        .toUpperCase()
    ).join(':');
    mac = `${profile.prefix}:${suffix}`;
  } while (usedMacs.has(mac));

  let ip = '';
  do {
    const octet = 100 + Math.floor(Math.random() * 140);
    ip = `192.168.1.${octet}`;
  } while (usedIps.has(ip));

  const now = new Date().toISOString();
  return {
    mac,
    ip,
    hostname: profile.hostname,
    name: profile.name,
    vendor: lookupVendor(mac),
    type: profile.type,
    status: 'unknown',
    online: true,
    signal: 45 + Math.floor(Math.random() * 45),
    bandwidthMbps: Number((3 + Math.random() * 28).toFixed(1)),
    firstSeen: now,
    lastSeen: now,
    notes: 'Detected joining WiFi network',
  };
}
