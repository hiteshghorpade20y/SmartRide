import React from "react";
import { Wine, AlertCircle, ShieldCheck } from "lucide-react";

export function AlcoholCard({ value = 0, limit = 1800, detected = false, online = true }) {
  const percentage = Math.min(100, Math.round((value / 4095) * 100));
  const isExceeded = detected || value > limit;

  let barBg = "bg-emerald-500";
  let statusText = "Clean / Sober";
  let badgeClass = "text-emerald-400 bg-emerald-950/60 border-emerald-800/60";

  if (isExceeded) {
    barBg = "bg-red-500";
    statusText = "ALCOHOL DETECTED";
    badgeClass = "text-red-400 bg-red-950/80 border-red-800 animate-pulse";
  } else if (value > limit * 0.75) {
    barBg = "bg-amber-500";
    statusText = "Elevated Vapor";
    badgeClass = "text-amber-400 bg-amber-950/60 border-amber-800/60";
  }

  return (
    <div className={`telemetry-card p-5 flex flex-col justify-between ${!online ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          MQ-3 Alcohol Sensor
        </span>
        <div className={`p-2 rounded-lg ${isExceeded ? "bg-red-950/70 text-red-400 border border-red-800/60" : "bg-slate-800/80 text-slate-400 border border-slate-700/60"}`}>
          <Wine size={18} />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold font-mono text-white tracking-tight">
            {online ? value : "—"}
          </span>
          <span className="text-xs text-slate-400 font-mono">/ 4095 ADC</span>
        </div>

        {/* Progress Bar */}
        <div className="mt-3">
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${barBg}`}
              style={{ width: online ? `${percentage}%` : "0%" }}
            />
          </div>

          <div className="flex items-center justify-between mt-2 text-xs">
            <span className={`px-2 py-0.5 rounded font-medium border text-[11px] ${badgeClass}`}>
              {online ? statusText : "Offline"}
            </span>
            <span className="text-slate-400">Limit: {limit}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
