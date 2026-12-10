import React from "react";
import { Cpu, Lightbulb, Clock, Check, X } from "lucide-react";
import { formatUptime, formatRelative } from "../../utils/format";

export function SystemCard({ mpuOk = true, rearLed = false, uptimeMs = 0, lastSeen = null, online = true }) {
  return (
    <div className={`telemetry-card p-5 flex flex-col justify-between ${!online ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          Hardware Diagnostics
        </span>
        <div className="p-2 rounded-lg bg-slate-800/80 text-slate-400 border border-slate-700/60">
          <Cpu size={18} />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div>
          <span className="text-slate-400 text-[11px] block">MPU Motion Sensor</span>
          <div className="flex items-center gap-1.5 font-medium mt-0.5">
            {mpuOk ? (
              <>
                <Check size={13} className="text-emerald-400" />
                <span className="text-emerald-400">Operational</span>
              </>
            ) : (
              <>
                <X size={13} className="text-red-400" />
                <span className="text-red-400">Bus Error</span>
              </>
            )}
          </div>
        </div>

        <div>
          <span className="text-slate-400 text-[11px] block">Rear LED Flasher</span>
          <div className="flex items-center gap-1.5 font-medium mt-0.5">
            <Lightbulb size={13} className={rearLed ? "text-red-400" : "text-slate-500"} />
            <span className={rearLed ? "text-red-400 font-semibold animate-pulse" : "text-slate-300"}>
              {rearLed ? "FLASHING (ALERT)" : "Standby (OFF)"}
            </span>
          </div>
        </div>

        <div>
          <span className="text-slate-400 text-[11px] block">Uptime</span>
          <div className="flex items-center gap-1 font-mono text-slate-200 mt-0.5">
            <Clock size={12} className="text-slate-500" />
            <span>{online ? formatUptime(uptimeMs) : "—"}</span>
          </div>
        </div>

        <div>
          <span className="text-slate-400 text-[11px] block">Last Seen</span>
          <div className="text-slate-300 font-medium mt-0.5 truncate">
            {formatRelative(lastSeen)}
          </div>
        </div>
      </div>
    </div>
  );
}
