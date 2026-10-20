import React from "react";
import { Activity, Zap } from "lucide-react";

export function ImpactCard({ accel = 9.81, peak = 9.81, limit = 25.0, online = true }) {
  const gForce = (accel / 9.80665).toFixed(2);
  const peakGForce = (peak / 9.80665).toFixed(2);
  const isHigh = accel > limit;

  return (
    <div className={`telemetry-card p-5 flex flex-col justify-between ${!online ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          Acceleration & Impact
        </span>
        <div className={`p-2 rounded-lg ${isHigh ? "bg-red-950/70 text-red-400 border border-red-800/60" : "bg-slate-800/80 text-slate-400 border border-slate-700/60"}`}>
          <Activity size={18} />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold font-mono text-white tracking-tight">
            {online ? accel.toFixed(2) : "—"}
          </span>
          <span className="text-xs text-slate-400 font-mono">
            m/s² ({online ? `${gForce}g` : "—"})
          </span>
        </div>

        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-800/80 text-xs">
          <div className="flex items-center gap-1.5 text-slate-300">
            <Zap size={13} className="text-amber-400" />
            <span>Peak: <strong className="text-white font-mono">{online ? `${peak.toFixed(1)} m/s²` : "—"}</strong> ({online ? `${peakGForce}g` : "—"})</span>
          </div>
          <span className="text-slate-400">Limit: {limit} m/s²</span>
        </div>
      </div>
    </div>
  );
}
