import React from "react";
import { SeverityBadge } from "../common/SeverityBadge";
import { formatDateTime } from "../../utils/format";
import { EVENT_DESCRIPTIONS } from "../../utils/constants";
import { Check, CheckCircle2 } from "lucide-react";

export function EventsTable({ events = [], onAcknowledge, isAcknowledging }) {
  if (events.length === 0) {
    return (
      <div className="telemetry-card p-12 text-center text-slate-500 text-sm">
        No events match the selected criteria.
      </div>
    );
  }

  return (
    <div className="telemetry-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-800 text-left text-xs sm:text-sm">
          <thead className="bg-slate-900/90 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Event Type</th>
              <th className="px-4 py-3">Severity</th>
              <th className="px-4 py-3">Description & Force</th>
              <th className="px-4 py-3">Occurred At</th>
              <th className="px-4 py-3">Status / Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {events.map((ev) => {
              const isAck = Boolean(ev.acknowledgedAt);
              const isCritical = ev.severity === "critical";

              return (
                <tr
                  key={ev.id}
                  className={`hover:bg-slate-800/30 transition-colors ${
                    !isAck && isCritical ? "bg-red-950/20" : ""
                  }`}
                >
                  <td className="px-4 py-3 font-mono text-slate-500 text-xs">
                    #{ev.id}
                  </td>
                  <td className="px-4 py-3 font-semibold text-white">
                    {EVENT_DESCRIPTIONS[ev.type] || ev.type}
                  </td>
                  <td className="px-4 py-3">
                    <SeverityBadge severity={ev.severity} />
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    <div>{ev.message || "—"}</div>
                    {ev.payload?.accel > 0 && (
                      <span className="inline-block mt-0.5 text-xs text-red-400 font-mono font-medium">
                        Impact: {ev.payload.accel} m/s²
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-400 font-mono text-xs whitespace-nowrap">
                    {formatDateTime(ev.occurredAt)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {isAck ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                        <Check size={14} />
                        <span>Ack {formatDateTime(ev.acknowledgedAt).split(" ")[1]}</span>
                      </span>
                    ) : isCritical ? (
                      <button
                        onClick={() => onAcknowledge(ev.id)}
                        disabled={isAcknowledging}
                        className="btn-danger text-xs py-1 px-2.5"
                      >
                        <CheckCircle2 size={13} />
                        <span>Acknowledge</span>
                      </button>
                    ) : (
                      <span className="text-slate-500 text-xs">Logged</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
