import React from 'react';
import {
  Laptop,
  Smartphone,
  Tv,
  Router,
  Gamepad2,
  Cpu,
  HelpCircle,
  ShieldCheck,
  Ban,
  Unlock,
  Pencil,
  Search,
  Signal,
  Activity,
} from 'lucide-react';

const TYPE_ICONS = {
  laptop: Laptop,
  phone: Smartphone,
  tv: Tv,
  router: Router,
  gaming: Gamepad2,
  iot: Cpu,
  unknown: HelpCircle,
};

const STATUS_BADGE = {
  trusted: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  unknown: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  blocked: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return 'Not reported';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) return null;
  const value = Number(seconds);
  if (!Number.isFinite(value)) return null;
  if (value < 3600) return `${Math.floor(value / 60)}m connected`;
  return `${Math.floor(value / 3600)}h ${Math.floor((value % 3600) / 60)}m connected`;
}

function timeAgo(iso) {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function DeviceList({
  devices,
  filterTab,
  onFilterTabChange,
  search,
  onSearchChange,
  onBlock,
  onUnblock,
  onTrust,
  onUntrust,
  onEdit,
  busyMac,
}) {
  const tabs = [
    { id: 'all', label: 'All' },
    { id: 'unknown', label: 'Unknown' },
    { id: 'trusted', label: 'Secured' },
    { id: 'blocked', label: 'Blocked' },
  ];

  const filtered = devices.filter((d) => {
    if (filterTab !== 'all' && d.status !== filterTab) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      d.name.toLowerCase().includes(q) ||
      d.ip.toLowerCase().includes(q) ||
      d.mac.toLowerCase().includes(q) ||
      d.vendor.toLowerCase().includes(q) ||
      (d.hostname || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
      <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onFilterTabChange(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                filterTab === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name, IP, MAC, vendor..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 text-sm">
          No devices match the current filter.
        </div>
      ) : (
        <div className="divide-y divide-slate-800/70">
          {filtered.map((device) => {
            const Icon = TYPE_ICONS[device.type] || HelpCircle;
            const isBusy = busyMac === device.mac;

            return (
              <div
                key={device.mac}
                className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                  device.status === 'unknown'
                    ? 'bg-amber-500/[0.04] hover:bg-amber-500/[0.07]'
                    : device.status === 'blocked'
                    ? 'bg-rose-500/[0.03] hover:bg-rose-500/[0.06]'
                    : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                      device.status === 'unknown'
                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                        : device.status === 'blocked'
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                        : 'bg-slate-800 border-slate-700 text-indigo-400'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-100 truncate">
                        {device.name}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full border capitalize ${
                          STATUS_BADGE[device.status]
                        }`}
                      >
                        {device.status === 'trusted' ? 'secured' : device.status}
                      </span>
                      {device.isGateway && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                          Gateway
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] ${
                          device.online ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            device.online ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        {device.online ? 'Online' : 'Offline'}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 font-mono">
                      <span>{device.ip}</span>
                      <span>{device.mac}</span>
                      <span className="font-sans text-slate-500">{device.vendor}</span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1" title="The 601ZT does not expose per-client WiFi signal strength">
                        <Signal className="w-3.5 h-3.5 text-slate-400" />
                        Signal: {device.signal === null || device.signal === undefined ? 'Not reported' : `${device.signal}%`}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Shown only when the router reports per-client throughput">
                        <Activity className="w-3.5 h-3.5 text-slate-400" />
                        Speed: {device.bandwidthKBps === null || device.bandwidthKBps === undefined ? 'Not reported' : `${device.bandwidthKBps} KB/s`}
                      </span>
                      <span>Router counter: {formatBytes(device.usageBytes)}</span>
                      {device.dailyUsedBytes !== null && device.dailyUsedBytes !== undefined && (
                        <span className={device.quotaExceeded ? 'text-rose-300 font-semibold' : ''}>
                          Today: {formatBytes(device.dailyUsedBytes)}{device.dailyLimitMB ? ` / ${device.dailyLimitMB} MB` : ''}
                        </span>
                      )}
                      {formatDuration(device.connectionSeconds) && <span>{formatDuration(device.connectionSeconds)}</span>}
                      <span>Last seen: {timeAgo(device.lastSeen)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {device.status !== 'trusted' && (
                    <button
                      disabled={isBusy}
                      onClick={() => onTrust(device.mac)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Trust
                    </button>
                  )}

                  {device.status === 'trusted' && !device.isGateway && (
                    <button
                      disabled={isBusy}
                      onClick={() => onUntrust(device.mac)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-700/60 text-slate-300 border border-slate-600 hover:bg-slate-700 disabled:opacity-50 transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Remove Protection
                    </button>
                  )}

                  {device.status === 'unknown' && !device.isGateway && (
                    <button
                      disabled={isBusy}
                      onClick={() => onBlock(device.mac)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 disabled:opacity-50 transition-colors"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Block
                    </button>
                  )}

                  {device.status === 'blocked' && (
                    <button
                      disabled={isBusy}
                      onClick={() => onUnblock(device.mac)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 disabled:opacity-50 transition-colors"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Unblock
                    </button>
                  )}

                  <button
                    onClick={() => onEdit(device)}
                    title="Edit device details"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent hover:border-slate-700 transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
