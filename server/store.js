import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.join(__dirname, 'data.json');

export function createInitialData() {
  const now = new Date();
  const minsAgo = (m) => new Date(now.getTime() - m * 60_000).toISOString();

  return {
    settings: {
      mode: 'demo', // 'demo' | 'live'
      autoBlockUnknown: false,
      blockingMethod: 'arp_isolation', // 'arp_isolation' | 'firewall_iptables' | 'router_mac_filter'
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
        notes: 'Primary workstation',
      },
      {
        mac: 'F0:18:98:4B:33:C2',
        ip: '192.168.1.18',
        hostname: 'iPhone-15-Pro',
        name: 'My iPhone 15',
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
        notes: '4K streaming',
      },
      {
        mac: 'C8:63:F1:5D:09:7E',
        ip: '192.168.1.31',
        hostname: 'PS5-Console',
        name: 'PlayStation 5',
        vendor: 'Sony Interactive Entertainment',
        type: 'gaming',
        status: 'trusted',
        online: false,
        signal: 0,
        bandwidthMbps: 0,
        firstSeen: minsAgo(1200),
        lastSeen: minsAgo(47),
        notes: '',
      },
      {
        mac: 'DC:A6:32:77:E4:19',
        ip: '192.168.1.45',
        hostname: 'raspberrypi',
        name: 'Home Assistant Pi',
        vendor: 'Raspberry Pi Trading',
        type: 'iot',
        status: 'trusted',
        online: true,
        signal: 84,
        bandwidthMbps: 1.4,
        firstSeen: minsAgo(3600),
        lastSeen: minsAgo(0),
        notes: 'Smart home hub',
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
        id: 'log-init-3',
        timestamp: minsAgo(4),
        type: 'alert',
        mac: '58:CB:52:8E:41:F0',
        ip: '192.168.1.104',
        message: 'Unknown device detected: android-9f3a2c (Xiaomi Communications)',
      },
      {
        id: 'log-init-2',
        timestamp: minsAgo(18),
        type: 'scan',
        message: 'Scheduled network scan completed — 6 active devices found',
      },
      {
        id: 'log-init-1',
        timestamp: minsAgo(60),
        type: 'system',
        message: 'WiFi Guard protection service started on 192.168.1.0/24',
      },
    ],
  };
}

export class Store {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      if (fs.existsSync(DATA_PATH)) {
        const raw = fs.readFileSync(DATA_PATH, 'utf-8');
        return JSON.parse(raw);
      }
    } catch (err) {
      console.error('Failed to read store, resetting:', err.message);
    }
    const initial = createInitialData();
    this.save(initial);
    return initial;
  }

  save(data = this.data) {
    this.data = data;
    try {
      fs.writeFileSync(DATA_PATH, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist store:', err.message);
    }
  }

  addLog(entry) {
    const log = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.data.logs.unshift(log);
    if (this.data.logs.length > 200) {
      this.data.logs = this.data.logs.slice(0, 200);
    }
    this.save();
    return log;
  }

  resetDemo() {
    const initial = createInitialData();
    this.save(initial);
    return initial;
  }
}
