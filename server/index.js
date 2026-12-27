import express from 'express';
import cors from 'cors';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Store } from './store.js';
import { scanRealNetwork, generateSimulatedIntruder, normalizeMac } from './scanner.js';
import { applyBlock, removeBlock } from './blocker.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const store = new Store();

app.use(cors());
app.use(express.json());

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

function getSystemInfo() {
  const interfaces = os.networkInterfaces();
  let localIp = '192.168.1.10';
  for (const list of Object.values(interfaces)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        localIp = iface.address;
        break;
      }
    }
  }
  return {
    hostname: os.hostname(),
    platform: os.platform(),
    localIp,
    isRoot: typeof process.getuid === 'function' ? process.getuid() === 0 : false,
  };
}

app.get('/api/state', (req, res) => {
  res.json({
    devices: store.data.devices,
    logs: store.data.logs,
    settings: store.data.settings,
    stats: computeStats(store.data.devices),
    systemInfo: getSystemInfo(),
  });
});

app.post('/api/scan', async (req, res) => {
  const { settings, devices } = store.data;
  const now = new Date().toISOString();

  if (settings.mode === 'live') {
    const result = await scanRealNetwork();
    const seenMacs = new Set();

    for (const found of result.devices) {
      seenMacs.add(found.mac);
      const existing = devices.find((d) => d.mac === found.mac);
      if (existing) {
        existing.ip = found.ip;
        existing.online = existing.status !== 'blocked';
        existing.lastSeen = now;
        existing.signal = found.signal;
        existing.bandwidthMbps = existing.status === 'blocked' ? 0 : found.bandwidthMbps;
      } else {
        const newDevice = {
          ...found,
          name: `Unknown ${found.vendor.split(' ')[0]} Device`,
          type: 'unknown',
          status: settings.autoBlockUnknown ? 'blocked' : 'unknown',
          firstSeen: now,
          lastSeen: now,
          notes: '',
        };
        if (settings.autoBlockUnknown) {
          newDevice.online = false;
          newDevice.bandwidthMbps = 0;
          await applyBlock(newDevice, settings);
          store.addLog({
            type: 'autoblock',
            mac: newDevice.mac,
            ip: newDevice.ip,
            message: `Auto-blocked unknown device ${newDevice.mac} (${newDevice.vendor})`,
          });
        } else {
          store.addLog({
            type: 'alert',
            mac: newDevice.mac,
            ip: newDevice.ip,
            message: `New unknown device discovered: ${newDevice.mac} (${newDevice.ip})`,
          });
        }
        devices.unshift(newDevice);
      }
    }

    for (const d of devices) {
      if (!seenMacs.has(d.mac) && !d.isGateway) {
        d.online = false;
        d.bandwidthMbps = 0;
      }
    }

    store.addLog({
      type: 'scan',
      message: result.error
        ? `Live scan finished with notice: ${result.error}`
        : `Live LAN scan completed — ${result.devices.length} active host(s) detected`,
    });
    store.save();
  } else {
    // Demo mode: fluctuate bandwidth & signal slightly for online devices
    for (const d of devices) {
      if (d.online && d.status !== 'blocked') {
        d.lastSeen = now;
        d.bandwidthMbps = Number(
          Math.max(0.2, (d.bandwidthMbps || 5) + (Math.random() - 0.5) * 4).toFixed(1)
        );
        d.signal = Math.min(100, Math.max(40, (d.signal || 80) + Math.floor((Math.random() - 0.5) * 6)));
      }
    }
    store.addLog({
      type: 'scan',
      message: `Network scan completed — ${devices.filter((d) => d.online).length} active devices on ${settings.networkName}`,
    });
    store.save();
  }

  res.json({
    devices: store.data.devices,
    logs: store.data.logs,
    stats: computeStats(store.data.devices),
  });
});

app.post('/api/simulate-intruder', async (req, res) => {
  const { settings, devices } = store.data;
  const intruder = generateSimulatedIntruder(devices);

  if (settings.autoBlockUnknown) {
    intruder.status = 'blocked';
    intruder.online = false;
    intruder.bandwidthMbps = 0;
    intruder.notes = 'Automatically blocked by WiFi Guard Shield';
    await applyBlock(intruder, settings);
    store.addLog({
      type: 'autoblock',
      mac: intruder.mac,
      ip: intruder.ip,
      message: `Shield auto-blocked unknown device: ${intruder.name} (${intruder.mac})`,
    });
  } else {
    store.addLog({
      type: 'alert',
      mac: intruder.mac,
      ip: intruder.ip,
      message: `Unknown device joined WiFi: ${intruder.name} (${intruder.ip} / ${intruder.mac})`,
    });
  }

  devices.unshift(intruder);
  store.save();

  res.json({
    device: intruder,
    autoBlocked: settings.autoBlockUnknown,
    devices: store.data.devices,
    logs: store.data.logs,
    stats: computeStats(store.data.devices),
  });
});

app.post('/api/devices/:mac/block', async (req, res) => {
  const mac = normalizeMac(decodeURIComponent(req.params.mac));
  const device = store.data.devices.find((d) => d.mac === mac);
  if (!device) return res.status(404).json({ error: 'Device not found' });
  if (device.isGateway) return res.status(400).json({ error: 'Cannot block the primary WiFi router/gateway' });

  const result = await applyBlock(device, store.data.settings);
  device.status = 'blocked';
  device.online = false;
  device.bandwidthMbps = 0;
  store.addLog({
    type: 'block',
    mac: device.mac,
    ip: device.ip,
    message: `Blocked ${device.name} (${device.mac}) — ${result.message}`,
  });
  store.save();

  res.json({
    device,
    result,
    devices: store.data.devices,
    logs: store.data.logs,
    stats: computeStats(store.data.devices),
  });
});

app.post('/api/devices/:mac/unblock', async (req, res) => {
  const mac = normalizeMac(decodeURIComponent(req.params.mac));
  const device = store.data.devices.find((d) => d.mac === mac);
  if (!device) return res.status(404).json({ error: 'Device not found' });

  const result = await removeBlock(device, store.data.settings);
  device.status = 'unknown';
  device.online = true;
  device.lastSeen = new Date().toISOString();
  device.bandwidthMbps = Number((2 + Math.random() * 8).toFixed(1));
  store.addLog({
    type: 'unblock',
    mac: device.mac,
    ip: device.ip,
    message: `Unblocked ${device.name} (${device.mac}) — ${result.message}`,
  });
  store.save();

  res.json({
    device,
    result,
    devices: store.data.devices,
    logs: store.data.logs,
    stats: computeStats(store.data.devices),
  });
});

app.post('/api/devices/:mac/trust', async (req, res) => {
  const mac = normalizeMac(decodeURIComponent(req.params.mac));
  const device = store.data.devices.find((d) => d.mac === mac);
  if (!device) return res.status(404).json({ error: 'Device not found' });

  if (device.status === 'blocked') {
    await removeBlock(device, store.data.settings);
  }
  device.status = 'trusted';
  device.online = true;
  device.lastSeen = new Date().toISOString();
  if (device.bandwidthMbps === 0) {
    device.bandwidthMbps = Number((1.5 + Math.random() * 6).toFixed(1));
  }
  store.addLog({
    type: 'trust',
    mac: device.mac,
    ip: device.ip,
    message: `Trusted device: ${device.name} (${device.mac}) added to allowlist`,
  });
  store.save();

  res.json({
    device,
    devices: store.data.devices,
    logs: store.data.logs,
    stats: computeStats(store.data.devices),
  });
});

app.post('/api/devices/block-all-unknown', async (req, res) => {
  const unknowns = store.data.devices.filter((d) => d.status === 'unknown' && !d.isGateway);
  for (const device of unknowns) {
    await applyBlock(device, store.data.settings);
    device.status = 'blocked';
    device.online = false;
    device.bandwidthMbps = 0;
  }
  if (unknowns.length > 0) {
    store.addLog({
      type: 'block',
      message: `Bulk action: blocked ${unknowns.length} unknown device(s)`,
    });
    store.save();
  }
  res.json({
    blockedCount: unknowns.length,
    devices: store.data.devices,
    logs: store.data.logs,
    stats: computeStats(store.data.devices),
  });
});

app.patch('/api/devices/:mac', (req, res) => {
  const mac = normalizeMac(decodeURIComponent(req.params.mac));
  const device = store.data.devices.find((d) => d.mac === mac);
  if (!device) return res.status(404).json({ error: 'Device not found' });

  const { name, type, notes } = req.body;
  if (typeof name === 'string' && name.trim()) device.name = name.trim();
  if (typeof type === 'string') device.type = type;
  if (typeof notes === 'string') device.notes = notes;
  store.save();

  res.json({ device, devices: store.data.devices });
});

app.delete('/api/devices/:mac', (req, res) => {
  const mac = normalizeMac(decodeURIComponent(req.params.mac));
  const idx = store.data.devices.findIndex((d) => d.mac === mac);
  if (idx === -1) return res.status(404).json({ error: 'Device not found' });
  const [removed] = store.data.devices.splice(idx, 1);
  store.addLog({
    type: 'system',
    mac: removed.mac,
    message: `Removed device ${removed.name} (${removed.mac}) from history`,
  });
  store.save();

  res.json({
    devices: store.data.devices,
    logs: store.data.logs,
    stats: computeStats(store.data.devices),
  });
});

app.patch('/api/settings', (req, res) => {
  const allowed = [
    'mode',
    'autoBlockUnknown',
    'blockingMethod',
    'subnet',
    'gateway',
    'networkName',
    'scanIntervalSec',
  ];
  const prevAutoBlock = store.data.settings.autoBlockUnknown;
  const prevMode = store.data.settings.mode;

  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      store.data.settings[key] = req.body[key];
    }
  }

  if (prevAutoBlock !== store.data.settings.autoBlockUnknown) {
    store.addLog({
      type: 'system',
      message: `Auto-Block Unknown Devices ${store.data.settings.autoBlockUnknown ? 'ENABLED' : 'DISABLED'}`,
    });
  }
  if (prevMode !== store.data.settings.mode) {
    store.addLog({
      type: 'system',
      message: `Switched scanner mode to ${store.data.settings.mode === 'live' ? 'Live LAN Mode' : 'Demo Simulation Mode'}`,
    });
  }
  store.save();

  res.json({
    settings: store.data.settings,
    logs: store.data.logs,
  });
});

app.delete('/api/logs', (req, res) => {
  store.data.logs = [];
  store.save();
  res.json({ logs: [] });
});

app.post('/api/reset-demo', (req, res) => {
  store.resetDemo();
  res.json({
    devices: store.data.devices,
    logs: store.data.logs,
    settings: store.data.settings,
    stats: computeStats(store.data.devices),
  });
});

app.get('/api/export/:listType', (req, res) => {
  const { listType } = req.params;
  const format = req.query.format || 'json';
  const filtered =
    listType === 'blocklist'
      ? store.data.devices.filter((d) => d.status === 'blocked')
      : store.data.devices.filter((d) => d.status === 'trusted');

  if (format === 'csv') {
    const header = 'MAC,IP,Name,Vendor,Status\n';
    const rows = filtered
      .map((d) => `"${d.mac}","${d.ip}","${d.name}","${d.vendor}","${d.status}"`)
      .join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="wifi-guard-${listType}.csv"`);
    return res.send(header + rows);
  }

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="wifi-guard-${listType}.json"`);
  res.send(JSON.stringify(filtered, null, 2));
});

if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(__dirname, '..', 'dist');
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

const PORT = process.env.PORT || 4000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`WiFi Guard API server listening on http://0.0.0.0:${PORT}`);
});
