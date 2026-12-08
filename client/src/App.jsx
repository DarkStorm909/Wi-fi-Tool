import React, { useEffect, useState, useCallback } from 'react';
import {
  Shield,
  ShieldAlert,
  Radar,
  UserPlus,
  Settings,
  LayoutDashboard,
  Ban,
  CheckCircle2,
  AlertTriangle,
  Router,
  RefreshCw,
} from 'lucide-react';
import { api, isAndroidNative } from './api.js';
import { StatsCards } from './components/StatsCards.jsx';
import { DeviceList } from './components/DeviceList.jsx';
import { DeviceModal } from './components/DeviceModal.jsx';
import { ActivityLog } from './components/ActivityLog.jsx';
import { SettingsPanel } from './components/SettingsPanel.jsx';

function formatTraffic(bytes) {
  if (bytes === null || bytes === undefined) return 'Not reported';
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export default function App() {
  const [state, setState] = useState(null);
  const [view, setView] = useState('dashboard'); // 'dashboard' | 'settings'
  const [filterTab, setFilterTab] = useState('all');
  const [search, setSearch] = useState('');
  const [scanning, setScanning] = useState(false);
  const [busyMac, setBusyMac] = useState(null);
  const [editingDevice, setEditingDevice] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, tone = 'info') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const loadState = useCallback(async () => {
    try {
      const data = await api.getState();
      setState(data);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await api.scan();
      setState((prev) => ({ ...prev, ...res }));
      showToast('Network scan completed', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleOpenRouter = async () => {
    try {
      await api.openRouterConsole();
      showToast('In Router Console: log in, open Connected Devices, then tap IMPORT VISIBLE CLIENTS.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleImportRouter = async () => {
    setScanning(true);
    try {
      const res = await api.importRouterClients();
      setState((prev) => ({ ...prev, ...res }));
      const exceeded = res.devices.find((device) => device.online && device.quotaExceeded);
      if (exceeded) {
        showToast(`${exceeded.name} reached its daily ${exceeded.dailyLimitMB} MB limit. Confirm the router block.`, 'warn');
        await api.blockOnRouter(exceeded.mac);
      } else {
        showToast(`Imported ${res.devices.filter((device) => device.online).length} router-verified connected device(s)`, 'success');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleSimulateIntruder = async () => {
    try {
      const res = await api.simulateIntruder();
      setState((prev) => ({
        ...prev,
        devices: res.devices,
        logs: res.logs,
        stats: res.stats,
      }));
      if (res.autoBlocked) {
        showToast(`Shield auto-blocked ${res.device.name}!`, 'success');
      } else {
        showToast(`Alert: Unknown device "${res.device.name}" joined WiFi!`, 'warn');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleBlock = async (mac) => {
    if (isAndroidNative()) {
      try {
        await api.blockOnRouter(mac);
        showToast(`Tap the red BLOCK ${mac} button in Router Console. The router will confirm the result.`, 'warn');
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }
    setBusyMac(mac);
    try {
      const res = await api.blockDevice(mac);
      setState((prev) => ({
        ...prev,
        devices: res.devices,
        logs: res.logs,
        stats: res.stats,
      }));
      showToast(`Blocked ${res.device.name}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyMac(null);
    }
  };

  const handleUnblock = async (mac) => {
    if (isAndroidNative()) {
      try {
        await api.unblockOnRouter(mac);
        showToast(`Tap the green UNBLOCK ${mac} button. Reconnect that device after the router confirms it.`, 'warn');
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }
    setBusyMac(mac);
    try {
      const res = await api.unblockDevice(mac);
      setState((prev) => ({
        ...prev,
        devices: res.devices,
        logs: res.logs,
        stats: res.stats,
      }));
      showToast(`Unblocked ${res.device.name}`, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyMac(null);
    }
  };

  const handleTrust = async (mac) => {
    setBusyMac(mac);
    try {
      const res = await api.trustDevice(mac);
      setState((prev) => ({
        ...prev,
        devices: res.devices,
        logs: res.logs,
        stats: res.stats,
      }));
      setFilterTab('trusted');
      showToast(`${res.device.name} moved to Secured Devices and is protected from accidental blocking`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyMac(null);
    }
  };

  const handleRemoveProtection = async (mac) => {
    try {
      const res = await api.updateDevice(mac, { status: 'unknown' });
      setState((prev) => ({ ...prev, devices: res.devices, stats: {
        ...prev.stats,
        trusted: Math.max(0, prev.stats.trusted - 1),
        unknown: prev.stats.unknown + 1,
      } }));
      setFilterTab('unknown');
      showToast('Protection removed. The device can now be reviewed or blocked.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleBlockAllUnknown = async () => {
    if (isAndroidNative()) {
      await handleOpenRouter();
      showToast('Block clients in the router console so the rule is actually enforced.', 'warn');
      return;
    }
    try {
      const res = await api.blockAllUnknown();
      setState((prev) => ({
        ...prev,
        devices: res.devices,
        logs: res.logs,
        stats: res.stats,
      }));
      showToast(`Blocked ${res.blockedCount} unknown device(s)`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveDevice = async (mac, payload) => {
    const before = state.devices.find((device) => device.mac === mac);
    const res = await api.updateDevice(mac, payload);
    setState((prev) => ({ ...prev, devices: res.devices }));

    const speedChanged = payload.downloadLimitKBps && payload.uploadLimitKBps &&
      (Number(payload.downloadLimitKBps) !== Number(before?.downloadLimitKBps) ||
       Number(payload.uploadLimitKBps) !== Number(before?.uploadLimitKBps));
    if (isAndroidNative() && speedChanged) {
      await api.setSpeedLimit(res.device, payload.downloadLimitKBps, payload.uploadLimitKBps);
      showToast('Tap the blue APPLY button in Router Console to activate the speed cap.', 'warn');
    } else {
      showToast('Device details updated', 'success');
    }
  };

  const handleDeleteDevice = async (mac) => {
    const res = await api.deleteDevice(mac);
    setState((prev) => ({
      ...prev,
      devices: res.devices,
      logs: res.logs,
      stats: res.stats,
    }));
    showToast('Device removed from list', 'info');
  };

  const handleUpdateSettings = async (patch) => {
    try {
      const res = await api.updateSettings(patch);
      setState((prev) => ({ ...prev, settings: res.settings, logs: res.logs }));
      if (patch.autoBlockUnknown !== undefined) {
        showToast(
          patch.autoBlockUnknown
            ? 'Auto-Block Shield ENABLED — unknown devices will be blocked automatically'
            : 'Auto-Block Shield disabled',
          patch.autoBlockUnknown ? 'success' : 'info'
        );
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSetTotalDataLimit = async (totalLimitMB, alertPercent) => {
    try {
      await api.setTotalDataLimit(totalLimitMB, alertPercent);
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, totalLimitMB: Number(totalLimitMB), totalLimitAlertPercent: Number(alertPercent) },
      }));
      showToast('Log in if needed, then press the orange SET TOTAL PLAN button.', 'warn');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleClearLogs = async () => {
    const res = await api.clearLogs();
    setState((prev) => ({ ...prev, logs: res.logs }));
  };

  const handleResetDemo = async () => {
    const res = await api.resetDemo();
    setState((prev) => ({ ...prev, ...res }));
    showToast('Demo network data reset', 'info');
  };

  if (!state) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Loading WiFi Guard...
      </div>
    );
  }

  const { devices, logs, settings, stats, systemInfo, routerImport, routerTraffic } = state;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-base text-white tracking-tight">WiFi Guard</h1>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    settings.mode === 'live'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  }`}
                >
                  {settings.mode === 'live' ? 'Live LAN' : 'Demo Mode'}
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                {settings.networkName} · {settings.subnet}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Auto-Block Shield Quick Toggle */}
            <button
              onClick={() =>
                handleUpdateSettings({ autoBlockUnknown: !settings.autoBlockUnknown })
              }
              className={`hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                settings.autoBlockUnknown
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              Auto-Block: {settings.autoBlockUnknown ? 'ON' : 'OFF'}
            </button>

            {settings.mode === 'demo' && (
              <button
                onClick={handleSimulateIntruder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Simulate Intruder</span>
              </button>
            )}

            {isAndroidNative() ? (
              <>
                <button
                  onClick={handleOpenRouter}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors"
                >
                  <Router className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Router Console</span>
                </button>
                <button
                  onClick={handleImportRouter}
                  disabled={scanning}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
                  {scanning ? 'Importing...' : 'Refresh List'}
                </button>
              </>
            ) : (
              <button
                onClick={handleScan}
                disabled={scanning}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-60 transition-colors"
              >
                <Radar className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
                {scanning ? 'Scanning...' : 'Scan Now'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setView('dashboard')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                view === 'dashboard'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Dashboard
            </button>
            <button
              onClick={() => setView('settings')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                view === 'settings'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Settings & Export
            </button>
          </div>
        </div>

        {isAndroidNative() && (
          <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 shrink-0">
                <Router className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-indigo-100">
                  Pocket WiFi 601ZT · Router-verified mode
                </div>
                <div className="text-xs text-indigo-200/75">
                  {routerImport
                    ? `${routerImport.count} clients imported from the router at ${new Date(routerImport.importedAt).toLocaleTimeString()}.`
                    : 'Open Router Console, log in, then tap SYNC TRAFFIC for accurate router counters.'}
                </div>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={handleOpenRouter} className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-white border border-slate-700">
                1. Open Router
              </button>
              <button onClick={handleImportRouter} className="px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white">
                2. Refresh List
              </button>
            </div>
          </div>
        )}

        {isAndroidNative() && routerTraffic?.syncedAt > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800"><div className="text-[11px] text-slate-500">Monthly download</div><div className="text-sm font-semibold text-white mt-1">{formatTraffic(routerTraffic.monthlyDownloadBytes)}</div></div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800"><div className="text-[11px] text-slate-500">Monthly upload</div><div className="text-sm font-semibold text-white mt-1">{formatTraffic(routerTraffic.monthlyUploadBytes)}</div></div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800"><div className="text-[11px] text-slate-500">Current download</div><div className="text-sm font-semibold text-emerald-300 mt-1">{routerTraffic.downloadKBps === null ? 'Not reported' : `${routerTraffic.downloadKBps} KB/s`}</div></div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800"><div className="text-[11px] text-slate-500">Current upload</div><div className="text-sm font-semibold text-sky-300 mt-1">{routerTraffic.uploadKBps === null ? 'Not reported' : `${routerTraffic.uploadKBps} KB/s`}</div></div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 col-span-2 lg:col-span-1"><div className="text-[11px] text-slate-500">Per-device counters</div><div className={`text-sm font-semibold mt-1 ${routerTraffic.perDeviceUsageSupported ? 'text-emerald-300' : 'text-amber-300'}`}>{routerTraffic.perDeviceUsageSupported ? 'Supported' : 'Not exposed by 601ZT'}</div></div>
          </div>
        )}

        {/* Unknown Device Alert Banner */}
        {stats.unknown > 0 && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-amber-200">
                  {stats.unknown} Unknown Device{stats.unknown > 1 ? 's' : ''} Detected on Your WiFi
                </div>
                <div className="text-xs text-amber-300/80">
                  Review unrecognized devices below to trust them or block their network access.
                </div>
              </div>
            </div>
            <button
              onClick={handleBlockAllUnknown}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shrink-0 transition-colors"
            >
              <Ban className="w-3.5 h-3.5" />
              Block All Unknown ({stats.unknown})
            </button>
          </div>
        )}

        {view === 'dashboard' ? (
          <>
            <StatsCards
              stats={stats}
              activeTab={filterTab}
              onSelectTab={setFilterTab}
            />

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2">
                <DeviceList
                  devices={devices}
                  filterTab={filterTab}
                  onFilterTabChange={setFilterTab}
                  search={search}
                  onSearchChange={setSearch}
                  onBlock={handleBlock}
                  onUnblock={handleUnblock}
                  onTrust={handleTrust}
                  onUntrust={handleRemoveProtection}
                  onEdit={setEditingDevice}
                  busyMac={busyMac}
                />
              </div>
              <div>
                <ActivityLog logs={logs} onClear={handleClearLogs} />
              </div>
            </div>
          </>
        ) : (
          <SettingsPanel
            settings={settings}
            systemInfo={systemInfo}
            onUpdate={handleUpdateSettings}
            onSetTotalDataLimit={handleSetTotalDataLimit}
            routerTraffic={routerTraffic}
            onResetDemo={handleResetDemo}
          />
        )}
      </main>

      {/* Edit Device Modal */}
      {editingDevice && (
        <DeviceModal
          device={editingDevice}
          onClose={() => setEditingDevice(null)}
          onSave={handleSaveDevice}
          onDelete={handleDeleteDevice}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl text-xs font-medium ${
              toast.tone === 'error'
                ? 'bg-rose-950 border-rose-700 text-rose-200'
                : toast.tone === 'warn'
                ? 'bg-amber-950 border-amber-700 text-amber-200'
                : toast.tone === 'success'
                ? 'bg-emerald-950 border-emerald-700 text-emerald-200'
                : 'bg-slate-900 border-slate-700 text-slate-200'
            }`}
          >
            {toast.tone === 'warn' || toast.tone === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
