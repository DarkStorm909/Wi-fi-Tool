# WiFi Guard — Block Unknown Devices from Your WiFi

A modern web dashboard + local network backend for monitoring devices connected to your WiFi network, detecting unrecognized devices, and blocking them with 1 click or automatically via **Auto-Block Shield**.

## Features

- **Device Discovery & Monitoring**: View all connected devices with IP address, MAC address, vendor (OUI lookup), signal strength, bandwidth, and last-seen time.
- **1-Click Block / Unblock / Trust**: Instantly isolate unknown devices, restore access, or add known devices to your Trusted Allowlist.
- **Auto-Block Shield**: Automatically block any unrecognized MAC address the moment it joins your WiFi.
- **Bulk Block All Unknown**: Alert banner lets you block all unrecognized devices at once.
- **Demo Mode & Live LAN Mode**:
  - **Demo Mode** (default): Safe interactive sandbox with a **"Simulate Intruder"** button to test alerts, blocking, and Auto-Block Shield immediately.
  - **Live LAN Mode**: Scans your real local network ARP table (`ip neigh` / `arp -a`) and supports `iptables` MAC filtering when run with root privileges on a Linux gateway/Raspberry Pi.
- **Router Export**: Export your Trusted Allowlist or Blocked MAC List as CSV or JSON for direct import into your router's admin panel.
- **Real-Time Security Activity Log**: Tracks every scan, alert, block, unblock, and trust event.

## Quick Start

```bash
npm install
npm run dev
```

- Web Dashboard: `http://localhost:5173`
- API Server: `http://localhost:4000`

### Production Build

```bash
npm run build
npm start
```
