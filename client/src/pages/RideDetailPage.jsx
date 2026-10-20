import React from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getSession } from "../api/client";
import { useTelemetryHistory } from "../hooks/useTelemetryHistory";
import { RideHeader } from "../components/rides/RideHeader";
import { TelemetryChart } from "../components/charts/TelemetryChart";
import { EventTimeline } from "../components/events/EventTimeline";
import { Spinner } from "../components/common/Spinner";
import { LineChart, Activity } from "lucide-react";

export function RideDetailPage() {
  const { id } = useParams();
  const sessionId = parseInt(id, 10);

  const { data: session, isLoading, error } = useQuery({
    queryKey: ["session", sessionId],
    queryFn: () => getSession(sessionId),
  });

  const { data: telemetryData, isLoading: telemetryLoading } = useTelemetryHistory(
    { sessionId },
    "raw"
  );

  if (isLoading) {
    return <Spinner message={`Loading telemetry for Trip #${sessionId}...`} />;
  }

  if (error || !session) {
    return (
      <div className="telemetry-card p-12 text-center text-red-400 text-sm">
        Failed to load trip #{sessionId}. The record could not be found.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RideHeader session={session} />

      {/* Ride Telemetry Chart */}
      <div className="telemetry-card p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <LineChart size={17} className="text-sky-400" />
          <h3 className="text-base font-bold text-white tracking-tight">
            Trip Telemetry Profile
          </h3>
        </div>

        {telemetryLoading ? (
          <Spinner message="Loading trip telemetry..." />
        ) : (
          <TelemetryChart points={telemetryData?.points || []} height={320} />
        )}
      </div>

      {/* Ride Events */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Activity size={17} className="text-sky-400" />
          <h3 className="text-base font-bold text-white tracking-tight">
            Events Occurred During Trip
          </h3>
        </div>
        <EventTimeline events={session.events || []} limit={50} />
      </div>
    </div>
  );
}
