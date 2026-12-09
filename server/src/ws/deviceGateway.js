const { telemetrySchema, eventSchema } = require("./schemas");
const deviceStateService = require("../services/deviceStateService");
const sessionService = require("../services/sessionService");
const telemetryService = require("../services/telemetryService");
const eventService = require("../services/eventService");
const configService = require("../services/configService");
const logger = require("../utils/logger");

// Active device connections map: deviceId -> ws
const activeConnections = new Map();
let broadcastFn = () => {};

function initDeviceGateway(wss, broadcastCallback) {
  broadcastFn = broadcastCallback;

  // Set up deviceStateService onOffline callback
  deviceStateService.setOnOfflineCallback(async () => {
    logger.warn({ deviceId: deviceStateService.deviceId }, "Device timed out (offline)");
    try {
      const offlineEv = await eventService.create({
        type: "DEVICE_OFFLINE",
        message: "Helmet connection timed out",
        sessionId: deviceStateService.currentSessionId,
        deviceId: deviceStateService.deviceId,
      });
      await sessionService.closeOpenSession(deviceStateService.deviceId);
      deviceStateService.setSessionId(null);

      broadcastFn("device:status", {
        online: false,
        lastSeen: deviceStateService.lastSeen,
      });
      broadcastFn("event:new", offlineEv);
    } catch (err) {
      logger.error({ err }, "Error handling device offline timeout");
    }
  });

  wss.on("connection", (ws, req, url) => {
    const deviceId = url.searchParams.get("deviceId") || "SAFERIDE-01";
    logger.info({ deviceId }, "Device WebSocket connected");

    // Close any existing connection for this device
    if (activeConnections.has(deviceId)) {
      const oldWs = activeConnections.get(deviceId);
      try {
        oldWs.close(4000, "Replaced by newer connection");
      } catch (e) {
        // ignore
      }
    }

    activeConnections.set(deviceId, ws);

    // Sync state
    const wasOffline = !deviceStateService.online;
    deviceStateService.touch();

    // 1) ATTACH LISTENERS SYNCHRONOUSLY IMMEDIATELY!
    ws.on("message", async (raw) => {
      deviceStateService.touch();

      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch (parseErr) {
        logger.warn({ parseErr, raw: raw.toString() }, "Dropped malformed JSON frame from device");
        return;
      }

      if (msg.type === "telemetry") {
        const val = telemetrySchema.safeParse(msg);
        if (!val.success) {
          logger.warn({ errors: val.error.errors, msg }, "Dropped invalid telemetry frame");
          return;
        }

        const validMsg = val.data;
        const prev = deviceStateService.telemetry;
        deviceStateService.setTelemetry(validMsg);

        // Broadcast to dashboard immediately
        broadcastFn("telemetry", {
          ...validMsg,
          receivedAt: new Date().toISOString(),
        });

        // Handle ride session transitions (open/close session)
        const activeSessionId = await sessionService.handleTransition(
          prev,
          validMsg,
          deviceId,
          deviceStateService
        );

        if (activeSessionId) {
          await sessionService.trackPeak(validMsg.accelPeak, activeSessionId);
          await telemetryService.maybeStore(validMsg, activeSessionId, deviceId);
        }
      } else if (msg.type === "event") {
        const val = eventSchema.safeParse(msg);
        if (!val.success) {
          logger.warn({ errors: val.error.errors, msg }, "Dropped invalid event frame");
          return;
        }

        const validMsg = val.data;
        const ev = await eventService.create({
          type: validMsg.event,
          message: validMsg.message || null,
          payload: {
            accel: validMsg.accel || 0,
            ...(validMsg.lat !== undefined && validMsg.lng !== undefined
              ? { lat: validMsg.lat, lng: validMsg.lng }
              : {}),
          },
          sessionId: deviceStateService.currentSessionId,
          deviceId,
        });

        if (ev.type === "FALL_DETECTED") {
          deviceStateService.setActiveAlert(ev);
          await sessionService.markFall(deviceStateService.currentSessionId);
        } else if (ev.type === "ALCOHOL_BLOCK") {
          await sessionService.incAlcoholBlocks(deviceStateService.currentSessionId);
        }

        broadcastFn("event:new", ev);
      } else {
        logger.warn({ type: msg.type }, "Unknown message type from device");
      }
    });

    ws.on("close", async (code, reason) => {
      logger.info({ deviceId, code, reason: reason ? reason.toString() : "" }, "Device WebSocket closed");
      if (activeConnections.get(deviceId) === ws) {
        activeConnections.delete(deviceId);
        deviceStateService.markOffline();
      }
    });

    ws.on("error", (err) => {
      logger.error({ err, deviceId }, "Device WebSocket socket error");
    });

    // 2) RUN ASYNC ON-CONNECT INITIALIZATION IN BACKGROUND
    (async () => {
      // Check if there was an open session from before
      const openSession = await sessionService.getOpenSession(deviceId);
      if (openSession) {
        deviceStateService.setSessionId(openSession.id);
      }

      // Check for any unacknowledged fall alert to restore into in-memory state
      const unackAlert = await eventService.getActiveCriticalAlert(deviceId);
      if (unackAlert) {
        deviceStateService.setActiveAlert(unackAlert);
      }

      // Push config to helmet on connect
      try {
        const cfg = await configService.getConfig(deviceId);
        if (ws.readyState === 1) {
          ws.send(
            JSON.stringify({
              type: "config",
              alcoholLimit: cfg.alcoholLimit,
              impactLimit: cfg.impactLimit,
              impactConfirmCount: cfg.impactConfirmCount,
            })
          );
        }
      } catch (err) {
        logger.error({ err, deviceId }, "Failed to send initial config to device");
      }

      // Record DEVICE_ONLINE event if it was previously offline
      if (wasOffline) {
        try {
          const onlineEv = await eventService.create({
            type: "DEVICE_ONLINE",
            message: "Helmet connected",
            sessionId: deviceStateService.currentSessionId,
            deviceId,
          });
          broadcastFn("device:status", {
            online: true,
            lastSeen: deviceStateService.lastSeen,
          });
          broadcastFn("event:new", onlineEv);
        } catch (err) {
          logger.error({ err }, "Failed to create DEVICE_ONLINE event");
        }
      } else {
        broadcastFn("device:status", {
          online: true,
          lastSeen: deviceStateService.lastSeen,
        });
      }
    })().catch((err) => {
      logger.error({ err, deviceId }, "Error in connection async initializer");
    });
  });
}

function isDeviceOnline(deviceId = "SAFERIDE-01") {
  const ws = activeConnections.get(deviceId);
  return ws && ws.readyState === 1; // WebSocket.OPEN
}

function sendCommandToDevice(command, deviceId = "SAFERIDE-01") {
  const ws = activeConnections.get(deviceId);
  if (!ws || ws.readyState !== 1) {
    return false;
  }
  ws.send(JSON.stringify({ type: "command", command }));
  return true;
}

function pushConfigToDevice(config, deviceId = "SAFERIDE-01") {
  const ws = activeConnections.get(deviceId);
  if (!ws || ws.readyState !== 1) {
    return false;
  }
  ws.send(
    JSON.stringify({
      type: "config",
      alcoholLimit: config.alcoholLimit,
      impactLimit: config.impactLimit,
      impactConfirmCount: config.impactConfirmCount,
    })
  );
  return true;
}

module.exports = {
  initDeviceGateway,
  isDeviceOnline,
  sendCommandToDevice,
  pushConfigToDevice,
};
