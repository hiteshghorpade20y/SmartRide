import React from "react";
import { useDeviceState } from "../../hooks/useDeviceState";
import { formatRelative } from "../../utils/format";
import { Wifi, WifiOff, AlertTriangle } from "lucide-react";

export function ConnectionBadge() {
  const { state } = useDeviceState();
  const { socketConnected, online, lastSeen } = state;

  if (!socketConnected) {
    return (
      <div className="status-badge bg-red-950/80 text-red-300 border border-red-800/80">
        <WifiOff size={13} />
        <span>Gateway Down</span>
      </div>
    );
  }

  if (!online) {
    return (
      <div
        className="status-badge bg-amber-950/70 text-amber-300 border border-amber-800/70"
        title={lastSeen ? `Last seen: ${lastSeen}` : "No connection recorded"}
      >
        <AlertTriangle size={13} />
        <span>Offline ({formatRelative(lastSeen)})</span>
      </div>
    );
  }

  return (
    <div className="status-badge bg-emerald-950/70 text-emerald-300 border border-emerald-800/70">
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
      </span>
      <Wifi size={13} />
      <span>Online</span>
    </div>
  );
}
