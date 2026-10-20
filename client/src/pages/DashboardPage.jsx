import React from "react";
import { useDeviceState } from "../hooks/useDeviceState";
import { useConfig } from "../hooks/useConfig";
import { StatusGrid } from "../components/status/StatusGrid";
import { LiveAccelChart } from "../components/charts/LiveAccelChart";
import { EventTimeline } from "../components/events/EventTimeline";
import { ResetAlertButton } from "../components/common/ResetAlertButton";

export function DashboardPage() {
  const { state } = useDeviceState();
  const { data: config } = useConfig();

  const alcoholLimit = config?.alcoholLimit || 1800;
  const impactLimit = config?.impactLimit || 25.0;

  return (
    <div className="space-y-6">
      {/* Cockpit Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Telemetry Cockpit
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time biometric, motion, and ignition interlock status
          </p>
        </div>
        <ResetAlertButton />
      </div>

      {/* 6-Card Status Grid */}
      <StatusGrid configLimit={alcoholLimit} impactLimit={impactLimit} />

      {/* Live Acceleration Chart */}
      <LiveAccelChart points={state.accelHistory} limit={impactLimit} />

      {/* Real-time Event Feed */}
      <EventTimeline events={state.recentEvents} limit={10} />
    </div>
  );
}
