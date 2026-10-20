import React from "react";
import { Outlet } from "react-router-dom";
import { Header } from "./Header";
import { AlertBanner } from "./AlertBanner";

export function Layout() {
  return (
    <div className="min-h-screen flex flex-col bg-canvas text-slate-100">
      <AlertBanner />
      <Header />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Outlet />
      </main>
      <footer className="border-t border-slate-800/80 py-4 text-center text-xs text-slate-500">
        SAFERide IoT Platform • ESP32 Smart Helmet Telemetry & Fall Protection
      </footer>
    </div>
  );
}
