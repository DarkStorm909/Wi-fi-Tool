import React from 'react';
import { Wifi, ShieldCheck, AlertTriangle, Ban } from 'lucide-react';

export function StatsCards({ stats, activeTab, onSelectTab }) {
  const cards = [
    {
      id: 'all',
      label: 'Active Devices',
      value: stats.online,
      sub: `${stats.total} total seen · ${stats.totalBandwidthKBps} KB/s`,
      icon: Wifi,
      color: 'text-sky-400',
      bg: 'bg-sky-500/10 border-sky-500/20',
    },
    {
      id: 'trusted',
      label: 'Secured Devices',
      value: stats.trusted,
      sub: 'Protected from accidental blocking',
      icon: ShieldCheck,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/20',
    },
    {
      id: 'unknown',
      label: 'Unknown Alerts',
      value: stats.unknown,
      sub: stats.unknown > 0 ? 'Action recommended' : 'No intruders detected',
      icon: AlertTriangle,
      color: stats.unknown > 0 ? 'text-amber-400' : 'text-slate-400',
      bg:
        stats.unknown > 0
          ? 'bg-amber-500/10 border-amber-500/30'
          : 'bg-slate-800/50 border-slate-700/50',
    },
    {
      id: 'blocked',
      label: 'Blocked Devices',
      value: stats.blocked,
      sub: 'Isolated from network',
      icon: Ban,
      color: 'text-rose-400',
      bg: 'bg-rose-500/10 border-rose-500/20',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        const selected = activeTab === card.id;
        return (
          <button
            key={card.id}
            onClick={() => onSelectTab(card.id)}
            className={`text-left p-4 rounded-xl border transition-all ${card.bg} ${
              selected ? 'ring-2 ring-indigo-500/70' : 'hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {card.label}
              </span>
              <Icon className={`w-5 h-5 ${card.color}`} />
            </div>
            <div className="text-3xl font-bold text-white">{card.value}</div>
            <div className="text-xs text-slate-400 mt-1">{card.sub}</div>
          </button>
        );
      })}
    </div>
  );
}
