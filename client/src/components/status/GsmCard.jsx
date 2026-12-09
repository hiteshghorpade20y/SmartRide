import React from "react";
import { RadioTower } from "lucide-react";

// AT+CSQ value (0-31) -> 0..4 bars + label
function signalInfo(csq) {
  if (typeof csq !== "number") return { bars: 0, label: "Unknown" };
  if (csq >= 20) return { bars: 4, label: "Excellent" };
  if (csq >= 15) return { bars: 3, label: "Good" };
  if (csq >= 10) return { bars: 2, label: "OK" };
  if (csq >= 2) return { bars: 1, label: "Weak" };
  return { bars: 0, label: "No signal" };
}

export function GsmCard({ gsmOk, gsmRegistered, gsmSignal, online }) {
  const known = online && typeof gsmOk === "boolean";
  const ready = known && gsmOk && gsmRegistered;
  const { bars, label } = signalInfo(gsmSignal);

  let title = "—";
  let detail = "Waiting for helmet";
  if (known && !gsmOk) {
    title = "Not Responding";
    detail = "Check GSM power (needs ~2 A peaks) and TX/RX wires";
  } else if (known && !gsmRegistered) {
    title = "No Network";
    detail = "SIM not registered yet. Check SIM, balance and antenna";
  } else if (ready) {
    title = "SMS Ready";
    detail = `Network registered · Signal ${label}${typeof gsmSignal === "number" ? ` (${gsmSignal}/31)` : ""}`;
  } else if (online) {
    detail = "Firmware does not report GSM status";
  }

  const iconStyle = ready
    ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60"
    : known
    ? "bg-red-950/60 text-red-400 border border-red-800/60"
    : "bg-slate-800/80 text-slate-400 border border-slate-700/60";

  return (
    <div className={`telemetry-card p-5 flex flex-col justify-between ${!online ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          GSM Module (SOS SMS)
        </span>
        <div className={`p-2 rounded-lg ${iconStyle}`}>
          <RadioTower size={18} />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-end justify-between">
          <div className="text-2xl font-bold text-white tracking-tight">{title}</div>
          {known && gsmOk && (
            <div className="flex items-end gap-1 h-6" aria-label={`Signal ${label}`}>
              {[1, 2, 3, 4].map((b) => (
                <span
                  key={b}
                  className={`w-1.5 rounded-sm ${b <= bars ? "bg-emerald-400" : "bg-slate-700"}`}
                  style={{ height: `${b * 25}%` }}
                />
              ))}
            </div>
          )}
        </div>
        <p className={`mt-2 text-xs ${known && !ready ? "text-red-400" : "text-slate-400"}`}>{detail}</p>
      </div>
    </div>
  );
}
