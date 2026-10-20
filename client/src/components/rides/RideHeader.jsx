import React from "react";
import { Link } from "react-router-dom";
import { formatDateTime, formatDuration } from "../../utils/format";
import { ArrowLeft, Clock, Zap, ShieldAlert } from "lucide-react";

export function RideHeader({ session }) {
  const isOngoing = !session.endedAt;

  return (
    <div className="telemetry-card p-5 sm:p-6 mb-6">
      <Link
        to="/rides"
        className="btn-secondary text-xs inline-flex mb-4"
      >
        <ArrowLeft size={13} />
        <span>Back to Rides</span>
      </Link>

      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Trip #{session.id}
            </h1>
            {isOngoing ? (
              <span className="status-badge bg-emerald-950/70 text-emerald-300 border border-emerald-800">
                In Progress
              </span>
            ) : (
              <span className="status-badge status-badge-info">
                Completed
              </span>
            )}
            {session.fallDetected && (
              <span className="status-badge status-badge-critical">
                Fall Logged
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Started: {formatDateTime(session.startedAt)} • Ended: {session.endedAt ? formatDateTime(session.endedAt) : "Active"}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-lg text-left">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              <Clock size={12} />
              <span>Duration</span>
            </div>
            <div className="text-sm font-bold font-mono text-white mt-0.5">
              {formatDuration(session.durationSec)}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-lg text-left">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              <Zap size={12} className="text-amber-400" />
              <span>Max Impact</span>
            </div>
            <div className={`text-sm font-bold font-mono mt-0.5 ${
              session.maxAccel > 25 ? "text-red-400" : "text-white"
            }`}>
              {(session.maxAccel || 0).toFixed(1)} m/s²
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-lg text-left">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              <ShieldAlert size={12} className="text-amber-400" />
              <span>Alcohol Flags</span>
            </div>
            <div className="text-sm font-bold font-mono text-white mt-0.5">
              {session.alcoholBlocks || 0}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
