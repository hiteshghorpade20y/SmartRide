import React from "react";
import { NavLink } from "react-router-dom";
import { LayoutDashboard, History, Route, Sliders } from "lucide-react";

export function NavBar() {
  const links = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard },
    { to: "/history", label: "History", icon: History },
    { to: "/rides", label: "Rides", icon: Route },
    { to: "/settings", label: "Thresholds", icon: Sliders },
  ];

  return (
    <nav className="flex items-center gap-1 sm:gap-1.5">
      {links.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
              isActive
                ? "bg-slate-800 text-white border border-slate-700 shadow-sm"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-850"
            }`
          }
        >
          <Icon size={15} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
