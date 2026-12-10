import React from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import { formatTime } from "../../utils/format";

export function LiveAccelChart({ points = [], limit = 25.0 }) {
  const chartData = points.map((p) => ({
    time: formatTime(new Date(p.t).toISOString()),
    accel: p.v,
    peak: p.peak || p.v,
  }));

  return (
    <div className="telemetry-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-bold text-white tracking-tight">
            Live Acceleration Dynamics (Last 60s)
          </h3>
          <p className="text-xs text-slate-400">
            Real-time total acceleration vector magnitude from the MPU sensor
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium">
          <div className="flex items-center gap-1.5 text-slate-300">
            <span className="w-3 h-0.5 bg-sky-500 inline-block rounded" />
            <span>Magnitude (m/s²)</span>
          </div>
          <div className="flex items-center gap-1.5 text-red-400">
            <span className="w-3 h-0.5 border-t-2 border-dashed border-red-500 inline-block" />
            <span>Threshold ({limit} m/s²)</span>
          </div>
        </div>
      </div>

      <div className="w-full h-64">
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-full text-slate-500 text-sm">
            Waiting for device telemetry stream...
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="accelGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" stroke="#475569" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis domain={[0, Math.max(35, limit + 5)]} stroke="#475569" tick={{ fontSize: 11, fill: "#64748b" }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "8px",
                  fontSize: "12px",
                  color: "#f8fafc",
                }}
              />
              <ReferenceLine
                y={limit}
                stroke="#ef4444"
                strokeDasharray="4 4"
                label={{ value: `Limit: ${limit}`, fill: "#ef4444", fontSize: 11, position: "top" }}
              />
              <Area
                type="monotone"
                dataKey="accel"
                name="Accel"
                stroke="#0ea5e9"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#accelGradient)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
