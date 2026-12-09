import React from "react";
import { MapPin, Satellite, ExternalLink } from "lucide-react";

export function LocationCard({ gpsFix, lat, lng, satellites, speedKmph, online }) {
  const hasFix = online && gpsFix && typeof lat === "number" && typeof lng === "number";
  const mapsUrl = hasFix ? `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}` : null;
  const embedUrl = hasFix
    ? `https://maps.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}&z=16&output=embed`
    : null;

  return (
    <div
      className={`telemetry-card p-5 flex flex-col justify-between md:col-span-2 lg:col-span-2 ${
        !online ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          GPS Location
        </span>
        <div
          className={`p-2 rounded-lg ${
            hasFix
              ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60"
              : "bg-slate-800/80 text-slate-400 border border-slate-700/60"
          }`}
        >
          <MapPin size={18} />
        </div>
      </div>

      <div className="mt-4 flex flex-col lg:flex-row gap-4">
        <div className="lg:w-2/5 space-y-2">
          <div className="text-2xl font-bold text-white tracking-tight">
            {!online ? "—" : hasFix ? "Location Locked" : "Waiting for GPS Fix"}
          </div>

          {hasFix && (
            <div className="font-mono text-sm text-slate-200">
              {lat.toFixed(6)}, {lng.toFixed(6)}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Satellite size={13} />
              {typeof satellites === "number" ? `${satellites} satellites` : "satellites: —"}
            </span>
            {typeof speedKmph === "number" && <span>{speedKmph.toFixed(1)} km/h</span>}
          </div>

          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              <ExternalLink size={13} />
              Open in Google Maps
            </a>
          )}

          {online && !hasFix && (
            <p className="text-xs text-slate-500">
              The NEO-6M needs a clear view of the sky. First fix can take 1–5 minutes outdoors.
            </p>
          )}
        </div>

        {embedUrl && (
          <iframe
            title="Helmet location"
            src={embedUrl}
            className="w-full lg:w-3/5 h-56 rounded-lg border border-slate-700/60"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        )}
      </div>
    </div>
  );
}
