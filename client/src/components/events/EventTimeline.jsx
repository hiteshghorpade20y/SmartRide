import React from "react";
import { SeverityBadge } from "../common/SeverityBadge";
import { formatTime, formatRelative } from "../../utils/format";
import { EVENT_DESCRIPTIONS } from "../../utils/constants";
import { Bell, AlertOctagon, Activity, ShieldAlert, Wifi } from "lucide-react";

export function EventTimeline({ events = [], limit = 10 }) {
  const displayEvents = events.slice(0, limit);

  const getEventIcon = (type) => {
    if (type === "FALL_DETECTED") return <AlertOctagon size={16} className="text-red-400" />;
    if (type === "ALCOHOL_BLOCK") return <ShieldAlert size={16} className="text-amber-400" />;
    if (type === "DEVICE_ONLINE" || type === "DEVICE_OFFLINE") return <Wifi size={16} className="text-sky-400" />;
    return <Activity size={16} className="text-slate-400" />;
  };

  return (
    <div className="telemetry-card p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Bell size={18} className="text-sky-400" />
          <h3 className="text-base font-bold text-white tracking-tight">
            Safety & System Event Log
          </h3>
        </div>
        <span className="text-xs text-slate-400">
          Latest {displayEvents.length} events
        </span>
      </div>

      {displayEvents.length === 0 ? (
        <div className="py-8 text-center text-slate-500 text-sm">
          No hardware or safety events logged.
        </div>
      ) : (
        <div className="space-y-2.5">
          {displayEvents.map((ev) => {
            const desc = EVENT_DESCRIPTIONS[ev.type] || ev.type;
            const hasImpact = ev.payload?.accel && ev.payload.accel > 0;

            return (
              <div
                key={ev.id || `${ev.type}-${ev.occurredAt}`}
                className="flex items-start gap-3.5 p-3 rounded-lg bg-slate-900/60 border border-slate-800/80 hover:bg-slate-850 transition-colors"
              >
                <div className="p-2 rounded-md bg-slate-800 border border-slate-700/60 mt-0.5 shrink-0">
                  {getEventIcon(ev.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-100">{desc}</span>
                      <SeverityBadge severity={ev.severity} />
                    </div>
                    <span className="text-xs text-slate-400 font-mono shrink-0">
                      {formatTime(ev.occurredAt)} ({formatRelative(ev.occurredAt)})
                    </span>
                  </div>

                  {ev.message && (
                    <p className="text-xs text-slate-300 mt-1">
                      {ev.message}
                    </p>
                  )}

                  {hasImpact && (
                    <p className="text-xs text-red-400 font-mono font-medium mt-1">
                      Recorded Impact: {ev.payload.accel} m/s²
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
