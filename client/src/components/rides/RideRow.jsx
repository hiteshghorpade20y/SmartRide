import React from "react";
import { Link } from "react-router-dom";
import { formatDateTime, formatDuration } from "../../utils/format";
import { ChevronRight, Clock, Zap } from "lucide-react";

export function RideRow({ session }) {
  const isOngoing = !session.endedAt;

  return (
    <Link
      to={`/rides/${session.id}`}
      className="telemetry-card p-4 sm:p-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 block hover:border-slate-600 transition-colors"
    >
      <div className="flex items-center gap-3.5">
        <div
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            isOngoing ? "bg-emerald-500 animate-pulse" : "bg-slate-600"
          }`}
          title={isOngoing ? "Trip currently in progress" : "Trip completed"}
        />

        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-white">
              Trip #{session.id}
            </span>
            {isOngoing && (
              <span className="status-badge bg-emerald-950/70 text-emerald-300 border border-emerald-800 text-[10px] py-0 px-2">
                Active
              </span>
            )}
            {session.fallDetected && (
              <span className="status-badge bg-red-950/80 text-red-200 border border-red-700 text-[10px] py-0 px-2">
                Fall Recorded
              </span>
            )}
          </div>
          <span className="text-xs text-slate-400 font-mono mt-0.5 block">
            Started {formatDateTime(session.startedAt)}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-5 sm:gap-6 text-xs text-slate-300">
        <div className="flex items-center gap-1.5 font-mono">
          <Clock size={14} className="text-slate-500" />
          <span>{formatDuration(session.durationSec)}</span>
        </div>

        <div className="flex items-center gap-1.5 font-mono">
          <Zap size={14} className="text-amber-400" />
          <span>{(session.maxAccel || 0).toFixed(1)} m/s²</span>
        </div>

        <ChevronRight size={16} className="text-slate-500" />
      </div>
    </Link>
  );
}
