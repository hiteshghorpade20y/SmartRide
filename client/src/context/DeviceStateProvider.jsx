import React, { createContext, useContext, useEffect, useReducer } from "react";
import { SocketContext } from "./SocketProvider";
import { deviceReducer, initialDeviceState } from "./deviceReducer";

export const DeviceStateContext = createContext(null);

export function DeviceStateProvider({ children }) {
  const socket = useContext(SocketContext);
  const [state, dispatch] = useReducer(deviceReducer, initialDeviceState);

  useEffect(() => {
    if (!socket) return;

    const handleConnect = () => dispatch({ type: "SOCKET_UP" });
    const handleDisconnect = () => dispatch({ type: "SOCKET_DOWN" });
    const handleSnapshot = (snap) => dispatch({ type: "HYDRATE", payload: snap });
    const handleTelemetry = (data) => dispatch({ type: "TELEMETRY", payload: data });
    const handleEventNew = (ev) => dispatch({ type: "EVENT_NEW", payload: ev });
    const handleDeviceStatus = (status) => dispatch({ type: "DEVICE_STATUS", payload: status });
    const handleAlertAck = (ack) => dispatch({ type: "ALERT_ACK", payload: ack });

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("snapshot", handleSnapshot);
    socket.on("telemetry", handleTelemetry);
    socket.on("event:new", handleEventNew);
    socket.on("device:status", handleDeviceStatus);
    socket.on("alert:acknowledged", handleAlertAck);

    if (socket.connected) {
      dispatch({ type: "SOCKET_UP" });
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("snapshot", handleSnapshot);
      socket.off("telemetry", handleTelemetry);
      socket.off("event:new", handleEventNew);
      socket.off("device:status", handleDeviceStatus);
      socket.off("alert:acknowledged", handleAlertAck);
    };
  }, [socket]);

  // Update browser document.title when activeAlert triggers
  useEffect(() => {
    if (state.activeAlert) {
      document.title = "🚨 FALL DETECTED — SAFERide";
    } else {
      document.title = "SAFERide — Smart Helmet Dashboard";
    }
  }, [state.activeAlert]);

  return (
    <DeviceStateContext.Provider value={{ state, dispatch }}>
      {children}
    </DeviceStateContext.Provider>
  );
}
