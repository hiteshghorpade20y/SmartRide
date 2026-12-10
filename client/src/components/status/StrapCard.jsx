import React from "react";
import { Lock, Unlock } from "lucide-react";

export function StrapCard({ locked, online, installed = true }) {
  const isLocked = Boolean(locked);

  if (installed === false) {
    return (
      <div className={`telemetry-card p-5 flex flex-col justify-between ${!online ? "opacity-60" : ""}`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Chin Strap
          </span>
          <div className="p-2 rounded-lg bg-slate-800/80 text-slate-500 border border-slate-700/60">
            <Unlock size={18} />
          </div>
        </div>
        <div className="mt-4">
          <div className="text-2xl font-bold text-slate-400 tracking-tight">No Strap Sensor</div>
          <p className="mt-2 text-xs text-slate-500">This helmet has no buckle switch fitted</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`telemetry-card p-5 flex flex-col justify-between ${!online ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          Chin Strap
        </span>
        <div className={`p-2 rounded-lg ${isLocked && online ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-slate-800/80 text-slate-400 border border-slate-700/60"}`}>
          {isLocked && online ? <Lock size={18} /> : <Unlock size={18} />}
        </div>
      </div>

      <div className="mt-4">
        <div className="text-2xl font-bold text-white tracking-tight">
          {online ? (isLocked ? "Fastened & Locked" : "Unbuckled") : "—"}
        </div>
        <p className="mt-2 text-xs text-slate-400">
          {isLocked && online ? "Buckle microswitch engaged" : "Latching mechanism open"}
        </p>
      </div>
    </div>
  );
}
