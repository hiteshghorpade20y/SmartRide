export const EVENT_DESCRIPTIONS = {
  FALL_DETECTED: "Crash / Severe Impact Detected",
  SMS_RESULT: "Emergency SMS Status",
  ALCOHOL_BLOCK: "Alcohol Vapor Safety Threshold Exceeded",
  SENSOR_FAULT: "MPU6050 Accelerometer Hardware Fault",
  HELMET_WORN: "Helmet Worn On Head",
  HELMET_REMOVED: "Helmet Removed",
  STRAP_LOCKED: "Chin Strap Buckled",
  STRAP_OPEN: "Chin Strap Unbuckled",
  DEVICE_HELLO: "Helmet Handshake Initiated",
  DEVICE_ONLINE: "Helmet Connected to Gateway",
  DEVICE_OFFLINE: "Helmet Offline / Heartbeat Lost",
  ALERT_ACKNOWLEDGED: "Safety Alert Acknowledged",
};

export const SEVERITY_COLORS = {
  info: {
    bg: "rgba(6, 182, 212, 0.15)",
    border: "rgba(6, 182, 212, 0.3)",
    text: "#22d3ee",
  },
  warning: {
    bg: "rgba(245, 158, 11, 0.15)",
    border: "rgba(245, 158, 11, 0.3)",
    text: "#fcd34d",
  },
  critical: {
    bg: "rgba(239, 68, 68, 0.2)",
    border: "rgba(239, 68, 68, 0.4)",
    text: "#fca5a5",
  },
};
