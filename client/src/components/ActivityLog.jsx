import React from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  Ban,
  ShieldCheck,
  Unlock,
  Radar,
  Info,
  Trash2,
} from 'lucide-react';

const LOG_STYLES = {
  alert: { icon: AlertTriangle, color: 'text-amber-400', bg: 'bg-amber-500/10' },
  autoblock: { icon: ShieldAlert, color: 'text-rose-400', bg: 'bg-rose-500/10' },
  block: { icon: Ban, color: 'text-rose-400', bg: 'bg-rose-500/10' },
  trust: { icon: ShieldCheck, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  unblock: { icon: Unlock, color: 'text-sky-400', bg: 'bg-sky-500/10' },
  scan: { icon: Radar, color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
  system: { icon: Info, color: 'text-slate-400', bg: 'bg-slate-800' },
};

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ActivityLog({ logs, onClear }) {
  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
      <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Security Activity Log</h2>
        {logs.length > 0 && (
          <button
            onClick={onClear}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="divide-y divide-slate-800/60 max-h-[540px] overflow-y-auto">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No security events recorded yet.
          </div>
        ) : (
          logs.map((log) => {
            const style = LOG_STYLES[log.type] || LOG_STYLES.system;
            const Icon = style.icon;
            return (
              <div key={log.id} className="p-3.5 flex items-start gap-3">
                <div className={`p-1.5 rounded-lg shrink-0 ${style.bg} ${style.color}`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-200 leading-relaxed">{log.message}</p>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {formatTime(log.timestamp)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
