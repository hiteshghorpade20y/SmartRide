import React from "react";
import { HardHat, Check, X } from "lucide-react";

export function HelmetCard({ worn, online }) {
  const isWorn = Boolean(worn);

  return (
    <div className={`telemetry-card p-5 flex flex-col justify-between ${!online ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          Helmet Sensor
        </span>
        <div className={`p-2 rounded-lg ${isWorn && online ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-slate-800/80 text-slate-400 border border-slate-700/60"}`}>
          <HardHat size={18} />
        </div>
      </div>

      <div className="mt-4">
        <div className="text-2xl font-bold text-white tracking-tight">
          {online ? (isWorn ? "Worn on Head" : "Helmet Removed") : "—"}
        </div>
        <div className="flex items-center gap-1.5 mt-2 text-xs">
          {isWorn && online ? (
            <>
              <Check size={14} className="text-emerald-400" />
              <span className="text-emerald-400 font-medium">Head contact confirmed</span>
            </>
          ) : (
            <>
              <X size={14} className="text-slate-400" />
              <span className="text-slate-400">Rider head absent</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
