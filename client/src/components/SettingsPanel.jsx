import React, { useState } from 'react';
import { Download, RotateCcw, Shield, Radio, Server, Gauge } from 'lucide-react';

export function SettingsPanel({ settings, systemInfo, onUpdate, onSetTotalDataLimit, routerTraffic, onResetDemo }) {
  const [totalLimitMB, setTotalLimitMB] = useState(settings.totalLimitMB || '');
  const [alertPercent, setAlertPercent] = useState(settings.totalLimitAlertPercent || 90);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-indigo-400" />
          <h2 className="text-base font-semibold text-white">Protection & Blocking Policy</h2>
        </div>

        <div className="flex items-center justify-between p-4 rounded-xl bg-slate-950 border border-slate-800">
          <div>
            <div className="text-sm font-medium text-white">Auto-Block Unknown Devices</div>
            <div className="text-xs text-slate-400 mt-0.5">
              Immediately isolate any unrecognized MAC address that joins your WiFi
            </div>
          </div>
          <button
            onClick={() => onUpdate({ autoBlockUnknown: !settings.autoBlockUnknown })}
            className={`relative w-12 h-6 rounded-full transition-colors ${
              settings.autoBlockUnknown ? 'bg-indigo-600' : 'bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                settings.autoBlockUnknown ? 'translate-x-6' : ''
              }`}
            />
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-2">
            Scanner Operating Mode
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => onUpdate({ mode: 'demo' })}
              className={`p-3 rounded-xl border text-left transition-all ${
                settings.mode === 'demo'
                  ? 'bg-indigo-600/15 border-indigo-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div className="text-sm font-medium">Demo / Simulation</div>
              <div className="text-xs text-slate-400 mt-0.5">
                Safe sandbox with simulated intruders
              </div>
            </button>
            <button
              onClick={() => onUpdate({ mode: 'live' })}
              className={`p-3 rounded-xl border text-left transition-all ${
                settings.mode === 'live'
                  ? 'bg-emerald-600/15 border-emerald-500 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div className="text-sm font-medium">Live LAN Scanner</div>
              <div className="text-xs text-slate-400 mt-0.5">
                Reads real ARP table (`ip neigh` / `arp -a`)
              </div>
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-2">
            Blocking Enforcement Engine
          </label>
          <select
            value={settings.blockingMethod}
            onChange={(e) => onUpdate({ blockingMethod: e.target.value })}
            className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="arp_isolation">ARP Isolation (LAN-level disconnect)</option>
            <option value="firewall_iptables">Linux Firewall (iptables MAC DROP)</option>
            <option value="router_mac_filter">Router MAC Filter Allowlist/Blocklist</option>
          </select>
        </div>
      </div>

      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6">
        <div className="flex items-center gap-2.5">
          <Radio className="w-5 h-5 text-sky-400" />
          <h2 className="text-base font-semibold text-white">Network & Router Export</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              WiFi Network Name (SSID)
            </label>
            <input
              type="text"
              value={settings.networkName}
              onChange={(e) => onUpdate({ networkName: e.target.value })}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Subnet CIDR
            </label>
            <input
              type="text"
              value={settings.subnet}
              onChange={(e) => onUpdate({ subnet: e.target.value })}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {systemInfo && (
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3 text-xs text-slate-400">
            <Server className="w-4 h-4 text-slate-500 shrink-0" />
            <div>
              Host: <span className="text-slate-200 font-mono">{systemInfo.hostname}</span> · IP:{' '}
              <span className="text-slate-200 font-mono">{systemInfo.localIp}</span> · Privileges:{' '}
              <span className={systemInfo.isRoot ? 'text-emerald-400' : 'text-amber-400'}>
                {systemInfo.isRoot ? 'Root (Full Enforcement)' : 'Standard User'}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="text-xs font-medium text-slate-400">
            Export MAC Lists for Router Admin Panel
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/export/allowlist?format=csv"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              Secured Device Allowlist (CSV)
            </a>
            <a
              href="/api/export/blocklist?format=csv"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              Blocked List (CSV)
            </a>
            <a
              href="/api/export/blocklist?format=json"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              Blocked List (JSON)
            </a>
          </div>
        </div>

        {onSetTotalDataLimit && (
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-amber-400" />
              <div className="text-sm font-semibold text-white">Total Pocket WiFi Data Plan</div>
            </div>
            <p className="text-xs text-slate-400">
              Applies to all devices combined and is stored on the Pocket WiFi, so its counter continues while your phone is away. The 601ZT firmware shows a warning at the threshold; it may require confirmation to disconnect and is not a guaranteed unattended hard cutoff.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Total plan (MB)</label>
                <input type="number" min="1" step="1" value={totalLimitMB} onChange={(e) => setTotalLimitMB(e.target.value)} placeholder="10240" className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Warning at (%)</label>
                <input type="number" min="1" max="100" step="1" value={alertPercent} onChange={(e) => setAlertPercent(e.target.value)} className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
              </div>
            </div>
            {routerTraffic?.totalMonthlyBytes !== null && routerTraffic?.totalMonthlyBytes !== undefined && (
              <div className="text-xs text-slate-400">Router currently reports {(routerTraffic.totalMonthlyBytes / 1024 / 1024).toFixed(1)} MB used this month.</div>
            )}
            <button
              onClick={() => onSetTotalDataLimit(totalLimitMB, alertPercent)}
              disabled={!totalLimitMB || Number(totalLimitMB) <= 0}
              className="w-full px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-40"
            >
              Configure Total Plan on Pocket WiFi
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-slate-800">
          <button
            onClick={onResetDemo}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Network Data
          </button>
        </div>
      </div>
    </div>
  );
}
