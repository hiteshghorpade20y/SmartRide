import React from "react";

export function SeverityBadge({ severity }) {
  const sev = (severity || "info").toLowerCase();

  let badgeClass = "status-badge-info";
  if (sev === "critical") badgeClass = "status-badge-critical";
  else if (sev === "warning") badgeClass = "status-badge-warning";
  else if (sev === "success") badgeClass = "status-badge-success";

  return <span className={`status-badge ${badgeClass}`}>{sev}</span>;
}
