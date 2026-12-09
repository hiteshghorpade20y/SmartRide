import React, { useEffect, useRef } from "react";
import { useDeviceState } from "../../hooks/useDeviceState";
import { ackEvent } from "../../api/client";
import { formatTime } from "../../utils/format";
import { AlertOctagon, CheckCircle2, MapPin } from "lucide-react";

export function AlertBanner() {
  const { state, dispatch } = useDeviceState();
  const { activeAlert } = state;
  const audioPlayedRef = useRef(false);

  useEffect(() => {
    if (activeAlert && !audioPlayedRef.current) {
      audioPlayedRef.current = true;
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.4);
          osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.7);
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.8);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.85);
        }
      } catch (err) {
        // Autoplay policy or error
      }
    } else if (!activeAlert) {
      audioPlayedRef.current = false;
    }
  }, [activeAlert]);

  if (!activeAlert) return null;

  const handleAcknowledge = async () => {
    try {
      await ackEvent(activeAlert.id);
      dispatch({ type: "ALERT_ACK" });
    } catch (err) {
      console.error("Failed to acknowledge alert:", err);
    }
  };

  const accel = activeAlert.payload?.accel ? `${Number(activeAlert.payload.accel).toFixed(1)} m/s²` : "";
  const { lat, lng } = activeAlert.payload || {};
  const mapsUrl =
    typeof lat === "number" && typeof lng === "number"
      ? `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`
      : null;

  return (
    <div className="sticky top-0 z-50 bg-red-950 border-b border-red-800 text-red-100 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-red-800 text-white shrink-0">
            <AlertOctagon size={18} strokeWidth={2.4} />
          </div>
          <div>
            <div className="flex items-center gap-2 font-display font-bold text-sm tracking-wide text-white uppercase">
              <span>CRITICAL: FALL / IMPACT DETECTED</span>
              {accel && (
                <span className="font-mono bg-red-900/80 px-2 py-0.5 rounded text-xs border border-red-700">
                  {accel}
                </span>
              )}
            </div>
            <p className="text-xs text-red-200/90">
              {activeAlert.message || "High-g impact detected by accelerometer"} • Occurred at {formatTime(activeAlert.occurredAt)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-red-800 hover:bg-red-700 text-white border border-red-600 transition-colors"
          >
            <MapPin size={14} />
            <span>Open Crash Location</span>
          </a>
        )}
        <button
          onClick={handleAcknowledge}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-red-900 shadow-sm transition-colors"
        >
          <CheckCircle2 size={14} />
          <span>Acknowledge Alert</span>
        </button>
        </div>
      </div>
    </div>
  );
}
