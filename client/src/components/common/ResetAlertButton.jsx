import React, { useState } from "react";
import { useDeviceState } from "../../hooks/useDeviceState";
import { sendCommand } from "../../api/client";
import { RotateCcw, Check } from "lucide-react";

export function ResetAlertButton() {
  const { state } = useDeviceState();
  const { online } = state;
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);

  const handleReset = async () => {
    if (!online) return;
    setLoading(true);
    setError(null);
    try {
      await sendCommand("RESET_ALERT");
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
    } catch (err) {
      setError(err.response?.data?.error?.message || "Failed to deliver reset command");
      setTimeout(() => setError(null), 3000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-end">
      <button
        onClick={handleReset}
        disabled={!online || loading}
        className="btn-secondary"
        title={online ? "Reset helmet alert state and clear rear warning LED" : "Helmet must be online to send commands"}
      >
        {success ? (
          <>
            <Check size={14} className="text-emerald-400" />
            <span className="text-emerald-400 font-medium">Command Sent!</span>
          </>
        ) : (
          <>
            <RotateCcw size={14} />
            <span>{loading ? "Sending..." : "Reset Helmet Alert"}</span>
          </>
        )}
      </button>
      {error && (
        <span className="text-[11px] text-red-400 mt-1">
          {error}
        </span>
      )}
    </div>
  );
}
