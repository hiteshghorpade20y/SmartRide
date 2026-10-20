import React from "react";
import { ConnectionBadge } from "./ConnectionBadge";
import { NavBar } from "./NavBar";
import { Shield } from "lucide-react";

export function Header() {
  return (
    <header className="sticky top-0 z-40 bg-slate-900/95 border-b border-slate-800 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-sky-600 text-white shadow-sm">
            <Shield size={20} strokeWidth={2.2} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-lg text-white tracking-tight">
                SAFERide
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wider uppercase bg-slate-800 text-sky-400 border border-slate-700">
                IoT Helmet
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">
              Telemetry Cockpit & Safety Interlock
            </p>
          </div>
        </div>

        {/* Navigation & Status */}
        <div className="flex items-center gap-4 sm:gap-6">
          <NavBar />
          <div className="h-5 w-px bg-slate-800 hidden sm:block" />
          <ConnectionBadge />
        </div>
      </div>
    </header>
  );
}
