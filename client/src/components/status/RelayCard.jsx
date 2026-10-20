import React from "react";
import { Power, CheckCircle, AlertTriangle } from "lucide-react";

export function RelayCard({ enabled = false, reasons = [], online = true }) {
  const isEnabled = Boolean(enabled) && online;

  return (
    <div className={`telemetry-card p-5 flex flex-col justify-between ${!online ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          Ignition Relay Interlock
        </span>
        <div className={`p-2 rounded-lg ${isEnabled ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60" : "bg-red-950/70 text-red-400 border border-red-800/60"}`}>
          <Power size={18} />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold tracking-wider uppercase border ${
            isEnabled
              ? "bg-emerald-950/60 text-emerald-300 border-emerald-700/60"
              : "bg-red-950/60 text-red-300 border-red-700/60"
          }`}>
            {online ? (isEnabled ? "IGNITION AUTHORIZED" : "START INTERLOCKED") : "STATUS UNKNOWN"}
          </span>
        </div>

        <div className="mt-2.5 text-xs">
          {online ? (
            isEnabled ? (
              <div className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle size={14} />
                <span>All safety conditions satisfied. Starter motor active.</span>
              </div>
            ) : (
              <div className="text-slate-300">
                <div className="flex items-center gap-1.5 text-red-400 font-medium mb-1">
                  <AlertTriangle size={13} />
                  <span>Interlock Criteria Active:</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-slate-400">
                  {reasons.length > 0 ? (
                    reasons.map((r, i) => <li key={i}>{r}</li>)
                  ) : (
                    <li>Safety conditions not met</li>
                  )}
                </ul>
              </div>
            )
          ) : (
            <span className="text-slate-500">Helmet offline</span>
          )}
        </div>
      </div>
    </div>
  );
}
