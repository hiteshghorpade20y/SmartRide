import { useContext } from "react";
import { DeviceStateContext } from "../context/DeviceStateProvider";

export function useDeviceState() {
  const context = useContext(DeviceStateContext);
  if (!context) {
    throw new Error("useDeviceState must be used within a DeviceStateProvider");
  }
  return context;
}
