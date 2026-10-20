import React, { useState, useEffect } from "react";
import { useConfig } from "../hooks/useConfig";
import { useDeviceState } from "../hooks/useDeviceState";
import { formatDateTime } from "../utils/format";
import { Sliders, Save, CheckCircle, Info } from "lucide-react";

export function SettingsPage() {
  const { data: config, updateConfig, isUpdating } = useConfig();
  const { state } = useDeviceState();
  const { online } = state;

  const [alcoholLimit, setAlcoholLimit] = useState(1800);
  const [impactLimit, setImpactLimit] = useState(25.0);
  const [impactConfirmCount, setImpactConfirmCount] = useState(3);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [pushedToDevice, setPushedToDevice] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (config) {
      if (config.alcoholLimit !== undefined) setAlcoholLimit(config.alcoholLimit);
      if (config.impactLimit !== undefined) setImpactLimit(config.impactLimit);
      if (config.impactConfirmCount !== undefined) setImpactConfirmCount(config.impactConfirmCount);
    }
  }, [config]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedSuccess(false);

    try {
      const res = await updateConfig({
        alcoholLimit: parseInt(alcoholLimit, 10),
        impactLimit: parseFloat(impactLimit),
        impactConfirmCount: parseInt(impactConfirmCount, 10),
      });

      setPushedToDevice(Boolean(res?.pushedToDevice));
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 4000);
    } catch (err) {
      setErrorMsg(err.response?.data?.error?.message || "Failed to update thresholds");
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
          Safety Thresholds & Firmware Configuration
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Tune helmet safety tripwires and impact thresholds. Settings push live to connected hardware.
        </p>
      </div>

      <div className="telemetry-card p-6 sm:p-7">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Alcohol Limit */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-semibold text-slate-200">
                MQ-3 Alcohol Trigger Limit
              </label>
              <span className="font-mono text-sm font-bold text-sky-400">
                {alcoholLimit} <span className="text-xs text-slate-400 font-normal">/ 4095 ADC</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              12-bit ADC raw limit above which ignition is interlocked and an alcohol event is raised.
            </p>
            <input
              type="range"
              min={0}
              max={4095}
              step={25}
              value={alcoholLimit}
              onChange={(e) => setAlcoholLimit(e.target.value)}
              className="w-full accent-sky-500 bg-slate-800 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>0 (Max Sensitivity)</span>
              <span>Default: 1800</span>
              <span>4095 (Least Sensitive)</span>
            </div>
          </div>

          <div className="h-px bg-slate-800" />

          {/* Impact Limit */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-semibold text-slate-200">
                Crash / Fall Impact Threshold
              </label>
              <span className="font-mono text-sm font-bold text-red-400">
                {impactLimit} m/s² <span className="text-xs text-slate-400 font-normal">(~{(impactLimit / 9.80665).toFixed(1)}g)</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Vector acceleration magnitude required to confirm an accident. MPU6050 full scale is ±8g (~78.4 m/s²).
            </p>
            <input
              type="range"
              min={10}
              max={78}
              step={0.5}
              value={impactLimit}
              onChange={(e) => setImpactLimit(e.target.value)}
              className="w-full accent-red-500 bg-slate-800 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>10.0 m/s² (~1.0g)</span>
              <span>Default: 25.0 m/s² (~2.5g)</span>
              <span>78.0 m/s² (~8.0g)</span>
            </div>
          </div>

          <div className="h-px bg-slate-800" />

          {/* Impact Confirm Count */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-semibold text-slate-200">
                Impact Debounce Confirmations
              </label>
              <span className="font-mono text-sm font-bold text-slate-200">
                {impactConfirmCount} <span className="text-xs text-slate-400 font-normal">samples</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Consecutive sensor readings above impact limit required to confirm crash. Filters road bumps.
            </p>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={impactConfirmCount}
              onChange={(e) => setImpactConfirmCount(e.target.value)}
              className="w-full accent-slate-400 bg-slate-800 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>1 (Instant)</span>
              <span>Default: 3</span>
              <span>10 (Debounced)</span>
            </div>
          </div>

          {/* Status feedback */}
          {savedSuccess && (
            <div className="flex items-center gap-2.5 p-3 rounded-lg bg-emerald-950/70 border border-emerald-800/70 text-emerald-300 text-xs">
              <CheckCircle size={16} />
              <span>
                Threshold configuration saved.{" "}
                {pushedToDevice
                  ? "Pushed live to active helmet via WebSocket."
                  : "Helmet offline — will sync upon next connection."}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-950/70 border border-red-800 text-red-300 text-xs">
              {errorMsg}
            </div>
          )}

          {/* Save Action */}
          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Info size={13} />
              <span>Updated: {config?.updatedAt ? formatDateTime(config.updatedAt) : "Default"}</span>
            </div>

            <button
              type="submit"
              disabled={isUpdating}
              className="btn-primary"
            >
              <Save size={15} />
              <span>{isUpdating ? "Saving..." : "Save & Sync Thresholds"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
