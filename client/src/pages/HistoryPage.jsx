import React, { useState } from "react";
import { useTelemetryHistory } from "../hooks/useTelemetryHistory";
import { useEvents } from "../hooks/useEvents";
import { TelemetryChart } from "../components/charts/TelemetryChart";
import { EventFilters } from "../components/events/EventFilters";
import { EventsTable } from "../components/events/EventsTable";
import { Pagination } from "../components/common/Pagination";
import { Spinner } from "../components/common/Spinner";
import { History, LineChart as ChartIcon } from "lucide-react";

export function HistoryPage() {
  const [rangePreset, setRangePreset] = useState("1h");
  const [bucket, setBucket] = useState("1m");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({});

  const getFromTime = (preset) => {
    const now = Date.now();
    if (preset === "1h") return new Date(now - 3600 * 1000).toISOString();
    if (preset === "6h") return new Date(now - 6 * 3600 * 1000).toISOString();
    if (preset === "24h") return new Date(now - 24 * 3600 * 1000).toISOString();
    if (preset === "7d") return new Date(now - 7 * 24 * 3600 * 1000).toISOString();
    return new Date(now - 3600 * 1000).toISOString();
  };

  const fromTime = getFromTime(rangePreset);
  const toTime = new Date().toISOString();

  const { data: telemetryData, isLoading: telemetryLoading } = useTelemetryHistory(
    { from: fromTime, to: toTime },
    bucket
  );

  const { data: eventsData, isLoading: eventsLoading, acknowledge, isAcknowledging } = useEvents(
    filters,
    page
  );

  const handleFilterChange = (key, val) => {
    setFilters((prev) => {
      const next = { ...prev };
      if (val === undefined) delete next[key];
      else next[key] = val;
      return next;
    });
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters({});
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
          Historical Audit & Timeseries
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Sensor trends, high-g impacts, and historical incident records
        </p>
      </div>

      {/* Telemetry section */}
      <div className="telemetry-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <ChartIcon size={17} className="text-sky-400" />
            <h3 className="text-base font-bold text-white tracking-tight">
              Telemetry Timeseries
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Range Presets */}
            <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-1 rounded-lg">
              {["1h", "6h", "24h", "7d"].map((r) => (
                <button
                  key={r}
                  onClick={() => setRangePreset(r)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold uppercase transition-colors ${
                    rangePreset === r
                      ? "bg-sky-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Bucket dropdown */}
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span>Bucket:</span>
              <select
                className="form-control text-xs py-1 px-2.5 w-auto"
                value={bucket}
                onChange={(e) => setBucket(e.target.value)}
              >
                <option value="raw">Raw (Full)</option>
                <option value="10s">10 Seconds</option>
                <option value="1m">1 Minute</option>
                <option value="5m">5 Minutes</option>
                <option value="1h">1 Hour</option>
              </select>
            </div>
          </div>
        </div>

        {telemetryLoading ? (
          <Spinner message="Fetching telemetry series..." />
        ) : (
          <TelemetryChart points={telemetryData?.points || []} height={280} />
        )}
      </div>

      {/* Events table section */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <History size={17} className="text-sky-400" />
          <h3 className="text-base font-bold text-white tracking-tight">
            Safety & System Alarm Registry
          </h3>
        </div>

        <EventFilters
          filters={filters}
          onFilterChange={handleFilterChange}
          onReset={handleResetFilters}
        />

        {eventsLoading ? (
          <Spinner message="Loading events..." />
        ) : (
          <>
            <EventsTable
              events={eventsData?.data || []}
              onAcknowledge={acknowledge}
              isAcknowledging={isAcknowledging}
            />
            <Pagination
              page={page}
              limit={eventsData?.limit || 20}
              total={eventsData?.total || 0}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
