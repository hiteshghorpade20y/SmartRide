import React from "react";
import { Filter, X } from "lucide-react";

export function EventFilters({ filters, onFilterChange, onReset }) {
  return (
    <div className="telemetry-card p-4 flex flex-wrap gap-3.5 items-center justify-between mb-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-sky-400 font-semibold text-xs tracking-wider uppercase">
          <Filter size={14} />
          <span>Filters</span>
        </div>

        {/* Severity */}
        <div>
          <select
            className="form-control text-xs py-1.5 px-3 w-auto"
            value={filters.severity || ""}
            onChange={(e) => onFilterChange("severity", e.target.value || undefined)}
          >
            <option value="">All Severities</option>
            <option value="critical">Critical (Impact/Fall)</option>
            <option value="warning">Warning (Alcohol/Fault)</option>
            <option value="info">Info (State Changes)</option>
          </select>
        </div>

        {/* Event Type */}
        <div>
          <select
            className="form-control text-xs py-1.5 px-3 w-auto"
            value={filters.type || ""}
            onChange={(e) => onFilterChange("type", e.target.value || undefined)}
          >
            <option value="">All Event Types</option>
            <option value="FALL_DETECTED">Fall Detected</option>
            <option value="ALCOHOL_BLOCK">Alcohol Block</option>
            <option value="SMS_RESULT">SMS Dispatch Result</option>
            <option value="HELMET_WORN">Helmet Worn</option>
            <option value="HELMET_REMOVED">Helmet Removed</option>
            <option value="STRAP_LOCKED">Strap Locked</option>
            <option value="STRAP_OPEN">Strap Open</option>
            <option value="DEVICE_ONLINE">Device Online</option>
            <option value="DEVICE_OFFLINE">Device Offline</option>
            <option value="ALERT_ACKNOWLEDGED">Alert Acknowledged</option>
          </select>
        </div>

        {/* Unacknowledged checkbox */}
        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-slate-700 text-sky-600 focus:ring-sky-500 bg-slate-900"
            checked={Boolean(filters.unacknowledged)}
            onChange={(e) => onFilterChange("unacknowledged", e.target.checked ? "true" : undefined)}
          />
          <span>Only Unacknowledged</span>
        </label>
      </div>

      <button
        onClick={onReset}
        className="btn-secondary text-xs py-1.5 px-2.5"
      >
        <X size={13} />
        <span>Reset</span>
      </button>
    </div>
  );
}
