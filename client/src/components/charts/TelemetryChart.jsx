import React from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { formatTime, formatDateTime } from "../../utils/format";

export function TelemetryChart({ points = [], height = 300 }) {
  const chartData = points.map((p) => ({
    time: formatTime(p.t),
    fullTime: formatDateTime(p.t),
    accelPeak: p.accelPeak || p.accel,
    alcoholAdc: p.alcoholAdc,
  }));

  if (chartData.length === 0) {
    return (
      <div className="telemetry-card flex items-center justify-center text-slate-500 text-sm" style={{ height: `${height}px` }}>
        No telemetry records found for the selected time window.
      </div>
    );
  }

  return (
    <div className="telemetry-card p-4 sm:p-5">
      <div style={{ width: "100%", height: `${height}px` }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="time" stroke="#475569" tick={{ fontSize: 11, fill: "#64748b" }} />
            <YAxis
              yAxisId="accel"
              stroke="#0284c7"
              tick={{ fontSize: 11, fill: "#38bdf8" }}
              label={{ value: "m/s²", angle: -90, position: "insideLeft", fill: "#38bdf8", fontSize: 11 }}
            />
            <YAxis
              yAxisId="alcohol"
              orientation="right"
              stroke="#f59e0b"
              tick={{ fontSize: 11, fill: "#fbbf24" }}
              label={{ value: "ADC", angle: 90, position: "insideRight", fill: "#fbbf24", fontSize: 11 }}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload;
                  return (
                    <div className="bg-slate-900 border border-slate-700 p-2.5 rounded-lg text-xs shadow-lg">
                      <div className="font-semibold text-white mb-1">{data.fullTime}</div>
                      <div className="text-sky-400">Peak Acceleration: {data.accelPeak} m/s²</div>
                      <div className="text-amber-400">MQ-3 Reading: {data.alcoholAdc} ADC</div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
            <Line
              yAxisId="accel"
              type="monotone"
              dataKey="accelPeak"
              name="Peak Acceleration (m/s²)"
              stroke="#0ea5e9"
              strokeWidth={2}
              dot={false}
            />
            <Bar
              yAxisId="alcohol"
              dataKey="alcoholAdc"
              name="Alcohol Sensor (ADC)"
              fill="#f59e0b"
              opacity={0.4}
              barSize={6}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
