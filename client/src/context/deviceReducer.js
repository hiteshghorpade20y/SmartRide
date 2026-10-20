export const initialDeviceState = {
  socketConnected: false,
  online: false,
  lastSeen: null,
  telemetry: null,
  accelHistory: [], // Ring buffer: last 60 samples { t, v, peak }
  activeAlert: null,
  recentEvents: [], // Newest first, max 10
};

export function deviceReducer(state, action) {
  switch (action.type) {
    case "SOCKET_UP":
      return {
        ...state,
        socketConnected: true,
      };

    case "SOCKET_DOWN":
      return {
        ...state,
        socketConnected: false,
      };

    case "HYDRATE": {
      const snap = action.payload || {};
      const newHistory = [...state.accelHistory];
      if (snap.telemetry && snap.telemetry.accel !== undefined && newHistory.length === 0) {
        newHistory.push({
          t: Date.now(),
          v: snap.telemetry.accel,
          peak: snap.telemetry.accelPeak || snap.telemetry.accel,
        });
      }

      return {
        ...state,
        online: Boolean(snap.online),
        lastSeen: snap.lastSeen || state.lastSeen,
        telemetry: snap.telemetry || state.telemetry,
        activeAlert: snap.activeAlert || null,
        recentEvents: snap.recentEvents || state.recentEvents,
        accelHistory: newHistory,
      };
    }

    case "TELEMETRY": {
      const data = action.payload;
      const point = {
        t: Date.now(),
        v: data.accel,
        peak: data.accelPeak !== undefined ? data.accelPeak : data.accel,
      };

      const newHistory = [...state.accelHistory, point];
      if (newHistory.length > 60) {
        newHistory.shift();
      }

      return {
        ...state,
        online: true,
        lastSeen: data.receivedAt || new Date().toISOString(),
        telemetry: data,
        accelHistory: newHistory,
      };
    }

    case "EVENT_NEW": {
      const ev = action.payload;
      const updatedEvents = [ev, ...state.recentEvents.filter((e) => e.id !== ev.id)].slice(0, 10);
      const newActiveAlert = ev.type === "FALL_DETECTED" ? ev : state.activeAlert;

      return {
        ...state,
        recentEvents: updatedEvents,
        activeAlert: newActiveAlert,
      };
    }

    case "DEVICE_STATUS":
      return {
        ...state,
        online: Boolean(action.payload.online),
        lastSeen: action.payload.lastSeen || state.lastSeen,
      };

    case "ALERT_ACK":
      return {
        ...state,
        activeAlert: null,
      };

    default:
      return state;
  }
}
