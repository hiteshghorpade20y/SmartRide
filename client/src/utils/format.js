import { format, formatDistanceToNow, parseISO } from "date-fns";

export function formatTime(isoString) {
  if (!isoString) return "—";
  try {
    return format(parseISO(isoString), "HH:mm:ss");
  } catch (e) {
    return isoString;
  }
}

export function formatDateTime(isoString) {
  if (!isoString) return "—";
  try {
    return format(parseISO(isoString), "MMM d, yyyy HH:mm:ss");
  } catch (e) {
    return isoString;
  }
}

export function formatRelative(isoString) {
  if (!isoString) return "Never";
  try {
    return formatDistanceToNow(parseISO(isoString), { addSuffix: true });
  } catch (e) {
    return isoString;
  }
}

export function formatDuration(seconds) {
  if (seconds === undefined || seconds === null) return "0s";
  const sec = Math.floor(seconds);
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;

  if (hrs > 0) {
    return `${hrs}h ${mins}m ${remSec}s`;
  }
  if (mins > 0) {
    return `${mins}m ${remSec}s`;
  }
  return `${remSec}s`;
}

export function formatUptime(uptimeMs) {
  if (!uptimeMs) return "0s";
  return formatDuration(uptimeMs / 1000);
}
