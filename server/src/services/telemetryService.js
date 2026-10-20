const { query } = require("../db/pool");
const env = require("../config/env");
const logger = require("../utils/logger");

class TelemetryService {
  constructor() {
    this.lastStoredAt = 0;
    this.lastState = null;
    this.accumulatedPeak = 0;
  }

  async getDeviceIdPk(deviceId = env.DEFAULT_DEVICE_ID) {
    const res = await query("SELECT id FROM devices WHERE device_id = $1", [deviceId]);
    if (res.rows.length === 0) {
      const ins = await query(
        "INSERT INTO devices (device_id) VALUES ($1) ON CONFLICT (device_id) DO UPDATE SET device_id = EXCLUDED.device_id RETURNING id",
        [deviceId]
      );
      return ins.rows[0].id;
    }
    return res.rows[0].id;
  }

  async maybeStore(msg, sessionId = null, deviceId = env.DEFAULT_DEVICE_ID) {
    if (msg.accelPeak > this.accumulatedPeak) {
      this.accumulatedPeak = msg.accelPeak;
    }

    // Write policy: only store while helmet_worn is true
    if (!msg.helmetWorn) {
      this.accumulatedPeak = 0;
      this.lastState = { ...msg };
      return;
    }

    const now = Date.now();
    const intervalPassed = now - this.lastStoredAt >= env.TELEMETRY_STORE_INTERVAL_MS;

    let booleanStateChanged = false;
    if (this.lastState) {
      booleanStateChanged =
        this.lastState.helmetWorn !== msg.helmetWorn ||
        this.lastState.strapLocked !== msg.strapLocked ||
        this.lastState.alcoholDetected !== msg.alcoholDetected ||
        this.lastState.mpuOk !== msg.mpuOk ||
        this.lastState.monitoring !== msg.monitoring ||
        this.lastState.relayEnabled !== msg.relayEnabled ||
        this.lastState.rearLed !== msg.rearLed;
    }

    if (intervalPassed || booleanStateChanged) {
      const peakToSave = Math.max(msg.accelPeak, this.accumulatedPeak);
      this.accumulatedPeak = 0;
      this.lastStoredAt = now;
      this.lastState = { ...msg };

      try {
        const deviceIdPk = await this.getDeviceIdPk(deviceId);
        await query(
          `INSERT INTO telemetry (
            device_id, session_id, helmet_worn, strap_locked,
            alcohol_adc, alcohol_detected, accel, accel_peak,
            mpu_ok, monitoring, relay_enabled, rear_led
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            deviceIdPk,
            sessionId,
            msg.helmetWorn,
            msg.strapLocked,
            msg.alcoholAdc,
            msg.alcoholDetected,
            msg.accel,
            peakToSave,
            msg.mpuOk,
            msg.monitoring,
            msg.relayEnabled,
            msg.rearLed,
          ]
        );
      } catch (err) {
        logger.error({ err }, "Failed to store telemetry row");
      }
    }
  }

  async getTelemetryHistory({ from, to, bucket = "1m", sessionId, deviceId = env.DEFAULT_DEVICE_ID }) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);

    let fromTime = from;
    let toTime = to;

    if (sessionId) {
      const sRes = await query("SELECT started_at, ended_at FROM ride_sessions WHERE id = $1", [sessionId]);
      if (sRes.rows.length > 0) {
        fromTime = sRes.rows[0].started_at;
        toTime = sRes.rows[0].ended_at || new Date().toISOString();
      }
    }

    if (!fromTime) {
      fromTime = new Date(Date.now() - 3600 * 1000).toISOString(); // 1h ago
    }
    if (!toTime) {
      toTime = new Date().toISOString();
    }

    if (bucket === "raw") {
      const res = await query(
        `SELECT recorded_at AS "t",
                accel,
                accel_peak AS "accelPeak",
                alcohol_adc AS "alcoholAdc"
         FROM telemetry
         WHERE device_id = $1 AND recorded_at BETWEEN $2 AND $3
         ORDER BY recorded_at ASC
         LIMIT 2000`,
        [deviceIdPk, fromTime, toTime]
      );
      return {
        bucket: "raw",
        points: res.rows,
      };
    }

    // Supported intervals: '10s' -> '10 seconds', '1m' -> '1 minute', '5m' -> '5 minutes', '1h' -> '1 hour'
    const intervalMap = {
      "10s": "10 seconds",
      "1m": "1 minute",
      "5m": "5 minutes",
      "1h": "1 hour",
    };
    const intervalStr = intervalMap[bucket] || "1 minute";

    const res = await query(
      `SELECT date_bin($4::interval, recorded_at, TIMESTAMPTZ '2000-01-01') AS bucket,
              ROUND(MAX(accel_peak)::numeric, 2)::float AS "accelPeak",
              ROUND(AVG(accel)::numeric, 2)::float AS "accel",
              ROUND(MAX(alcohol_adc)::numeric, 0)::int AS "alcoholAdc"
       FROM telemetry
       WHERE device_id = $1 AND recorded_at BETWEEN $2 AND $3
       GROUP BY bucket
       ORDER BY bucket ASC`,
      [deviceIdPk, fromTime, toTime, intervalStr]
    );

    const points = res.rows.map((row) => ({
      t: row.bucket,
      accelPeak: row.accelPeak,
      accel: row.accel,
      alcoholAdc: row.alcoholAdc,
    }));

    return {
      bucket,
      points,
    };
  }
}

const telemetryService = new TelemetryService();
module.exports = telemetryService;
