import React, { useState } from 'react';
import { X, Trash2 } from 'lucide-react';

const DEVICE_TYPES = [
  { id: 'laptop', label: 'Laptop / PC' },
  { id: 'phone', label: 'Phone / Tablet' },
  { id: 'tv', label: 'Smart TV' },
  { id: 'gaming', label: 'Gaming Console' },
  { id: 'iot', label: 'IoT / Smart Home' },
  { id: 'router', label: 'Router / AP' },
  { id: 'unknown', label: 'Unknown' },
];

export function DeviceModal({ device, onClose, onSave, onDelete }) {
  const [name, setName] = useState(device.name || '');
  const [type, setType] = useState(device.type || 'unknown');
  const [notes, setNotes] = useState(device.notes || '');
  const [dailyLimitMB, setDailyLimitMB] = useState(device.dailyLimitMB || '');
  const [downloadLimitMbps, setDownloadLimitMbps] = useState(device.downloadLimitMbps || '');
  const [uploadLimitMbps, setUploadLimitMbps] = useState(device.uploadLimitMbps || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(device.mac, {
        name,
        type,
        notes,
        dailyLimitMB: dailyLimitMB === '' ? null : Number(dailyLimitMB),
        downloadLimitMbps: downloadLimitMbps === '' ? null : Number(downloadLimitMbps),
        uploadLimitMbps: uploadLimitMbps === '' ? null : Number(uploadLimitMbps),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md max-h-[92vh] shadow-2xl overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-white">Edit Device</h3>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              {device.mac} · {device.ip}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Device Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Device Category
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500"
            >
              {DEVICE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3 space-y-3">
            <div>
              <div className="text-xs font-semibold text-slate-200">Daily data limit</div>
              <p className="text-[11px] text-amber-300/80 mt-1">
                {device.usageBytes === null || device.usageBytes === undefined
                  ? 'Unavailable: this 601ZT firmware has not reported per-device byte counters. WiFi Guard will not estimate or enforce a fake quota.'
                  : 'Uses the router’s per-device byte counter and resets daily.'}
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Limit (MB per day)</label>
              <input
                type="number"
                min="1"
                step="1"
                value={dailyLimitMB}
                disabled={device.usageBytes === null || device.usageBytes === undefined}
                onChange={(e) => setDailyLimitMB(e.target.value)}
                placeholder="e.g. 500"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white disabled:opacity-40 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3 space-y-3">
            <div>
              <div className="text-xs font-semibold text-slate-200">Router speed cap</div>
              <p className="text-[11px] text-slate-400 mt-1">Applied by IP through the Pocket WiFi’s rate-limit API. Both values are required.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Download Mbps</label>
                <input type="number" min="0.1" step="0.1" value={downloadLimitMbps} onChange={(e) => setDownloadLimitMbps(e.target.value)} placeholder="2" className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Upload Mbps</label>
                <input type="number" min="0.1" step="0.1" value={uploadLimitMbps} onChange={(e) => setUploadLimitMbps(e.target.value)} placeholder="1" className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes about this device..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-between gap-2">
            {!device.isGateway ? (
              <button
                type="button"
                onClick={async () => {
                  await onDelete(device.mac);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-500/10 border border-rose-500/20"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
