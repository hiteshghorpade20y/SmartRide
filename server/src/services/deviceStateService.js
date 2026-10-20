const env = require("../config/env");

class DeviceStateService {
  constructor() {
    this.deviceId = env.DEFAULT_DEVICE_ID;
    this.online = false;
    this.lastSeen = null;
    this.telemetry = null;
    this.activeAlert = null;
    this.currentSessionId = null;
    this.offlineTimer = null;
    this.onOfflineCallback = null;
  }

  setOnOfflineCallback(cb) {
    this.onOfflineCallback = cb;
  }

  touch() {
    this.lastSeen = new Date().toISOString();
    if (!this.online) {
      this.online = true;
    }
    this.resetOfflineTimer();
  }

  resetOfflineTimer() {
    if (this.offlineTimer) {
      clearTimeout(this.offlineTimer);
    }
    this.offlineTimer = setTimeout(() => {
      this.markOffline();
    }, env.DEVICE_OFFLINE_TIMEOUT_MS);
  }

  markOffline() {
    if (this.offlineTimer) {
      clearTimeout(this.offlineTimer);
      this.offlineTimer = null;
    }
    if (this.online) {
      this.online = false;
      if (this.onOfflineCallback) {
        this.onOfflineCallback();
      }
    }
  }

  setTelemetry(telemetry) {
    this.telemetry = telemetry;
    this.touch();
  }

  setActiveAlert(event) {
    this.activeAlert = event;
  }

  clearActiveAlert() {
    this.activeAlert = null;
  }

  setSessionId(id) {
    this.currentSessionId = id;
  }

  getStatus() {
    return {
      deviceId: this.deviceId,
      online: this.online,
      lastSeen: this.lastSeen,
      telemetry: this.telemetry,
      activeAlert: this.activeAlert,
      currentSessionId: this.currentSessionId,
    };
  }
}

const deviceStateService = new DeviceStateService();
module.exports = deviceStateService;
