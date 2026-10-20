import React from "react";
import { formatDuration } from "../../utils/format";
import { Bike, Clock, AlertTriangle, ShieldAlert, Zap } from "lucide-react";

export function StatsSummary({ stats = {}, range = "7d", onRangeChange }) {
  const cards = [
    {
      label: "Total Trips",
      value: stats.rides || 0,
      icon: Bike,
    },
    {
      label: "Time on Road",
      value: formatDuration(stats.totalRideSec || 0),
      icon: Clock,
    },
    {
      label: "Fall Incidents",
      value: stats.falls || 0,
      icon: AlertTriangle,
      alert: stats.falls > 0,
    },
    {
      label: "Alcohol Interlocks",
      value: stats.alcoholBlocks || 0,
      icon: ShieldAlert,
      warning: stats.alcoholBlocks > 0,
    },
    {
      label: "Peak Impact",
      value: `${(stats.maxAccel || 0).toFixed(1)} m/s²`,
      icon: Zap,
    },
  ];

  return (
    <div className="mb-6">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight">Rider Safety & Travel Summary</h2>
          <p className="text-xs text-slate-400">Aggregated riding metrics across selected duration</p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-lg">
          {["24h", "7d", "30d"].map((r) => (
            <button
              key={r}
              onClick={() => onRangeChange(r)}
              className={`px-3 py-1 rounded text-xs font-semibold uppercase transition-colors ${
                range === r
                  ? "bg-sky-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <div
              key={i}
              className="telemetry-card p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  {c.label}
                </span>
                <div className={`p-1.5 rounded-md ${
                  c.alert
                    ? "bg-red-950/70 text-red-400 border border-red-800/60"
                    : c.warning
                    ? "bg-amber-950/70 text-amber-400 border border-amber-800/60"
                    : "bg-slate-800/80 text-slate-400 border border-slate-700/60"
                }`}>
                  <Icon size={16} />
                </div>
              </div>

              <div className="mt-3">
                <span className={`text-xl font-bold font-mono tracking-tight ${
                  c.alert ? "text-red-400" : c.warning ? "text-amber-400" : "text-white"
                }`}>
                  {c.value}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
