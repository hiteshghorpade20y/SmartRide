import React from "react";
import { RideRow } from "./RideRow";

export function RideList({ sessions = [] }) {
  if (sessions.length === 0) {
    return (
      <div className="telemetry-card p-12 text-center text-slate-500 text-sm">
        No ride sessions recorded. Wearing the helmet will automatically start an active session.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sessions.map((s) => (
        <RideRow key={s.id} session={s} />
      ))}
    </div>
  );
}
