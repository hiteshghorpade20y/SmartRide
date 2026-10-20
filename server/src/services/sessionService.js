const { query } = require("../db/pool");
const env = require("../config/env");
const logger = require("../utils/logger");

class SessionService {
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

  async getOpenSession(deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const res = await query(
      "SELECT * FROM ride_sessions WHERE device_id = $1 AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1",
      [deviceIdPk]
    );
    return res.rows[0] || null;
  }

  async startSession(deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    // Ensure any previously unclosed session is closed first
    await this.closeOpenSession(deviceId);

    const res = await query(
      "INSERT INTO ride_sessions (device_id, started_at) VALUES ($1, NOW()) RETURNING *",
      [deviceIdPk]
    );
    const session = res.rows[0];
    logger.info({ sessionId: session.id }, "Started new ride session");
    return session;
  }

  async closeOpenSession(deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const res = await query(
      "UPDATE ride_sessions SET ended_at = NOW() WHERE device_id = $1 AND ended_at IS NULL RETURNING *",
      [deviceIdPk]
    );
    if (res.rows.length > 0) {
      logger.info({ sessionId: res.rows[0].id }, "Closed ride session");
      return res.rows[0];
    }
    return null;
  }

  async handleTransition(prevTelemetry, newTelemetry, deviceId = env.DEFAULT_DEVICE_ID, deviceState) {
    const prevWorn = prevTelemetry ? prevTelemetry.helmetWorn : false;
    const newWorn = newTelemetry.helmetWorn;

    if (!prevWorn && newWorn) {
      // Transition false -> true: open session
      const session = await this.startSession(deviceId);
      if (deviceState) {
        deviceState.setSessionId(session.id);
      }
      return session.id;
    } else if (prevWorn && !newWorn) {
      // Transition true -> false: close session
      await this.closeOpenSession(deviceId);
      if (deviceState) {
        deviceState.setSessionId(null);
      }
      return null;
    }

    return deviceState ? deviceState.currentSessionId : null;
  }

  async trackPeak(accelPeak, sessionId) {
    if (!sessionId || !accelPeak) return;
    try {
      await query(
        "UPDATE ride_sessions SET max_accel = GREATEST(max_accel, $1) WHERE id = $2",
        [accelPeak, sessionId]
      );
    } catch (err) {
      logger.error({ err, sessionId }, "Failed to track peak acceleration");
    }
  }

  async markFall(sessionId) {
    if (!sessionId) return;
    try {
      await query(
        "UPDATE ride_sessions SET fall_detected = true WHERE id = $1",
        [sessionId]
      );
    } catch (err) {
      logger.error({ err, sessionId }, "Failed to mark fall in session");
    }
  }

  async incAlcoholBlocks(sessionId) {
    if (!sessionId) return;
    try {
      await query(
        "UPDATE ride_sessions SET alcohol_blocks = alcohol_blocks + 1 WHERE id = $1",
        [sessionId]
      );
    } catch (err) {
      logger.error({ err, sessionId }, "Failed to increment alcohol blocks in session");
    }
  }

  async getSessions({ page = 1, limit = 20, from, to, deviceId = env.DEFAULT_DEVICE_ID }) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const offset = (page - 1) * limit;

    let whereConditions = ["device_id = $1"];
    let params = [deviceIdPk];
    let pIdx = 2;

    if (from) {
      whereConditions.push(`started_at >= $${pIdx++}`);
      params.push(from);
    }
    if (to) {
      whereConditions.push(`started_at <= $${pIdx++}`);
      params.push(to);
    }

    const whereClause = whereConditions.join(" AND ");

    const countRes = await query(
      `SELECT COUNT(*)::int AS total FROM ride_sessions WHERE ${whereClause}`,
      params
    );
    const total = countRes.rows[0].total;

    const queryStr = `
      SELECT id,
             started_at AS "startedAt",
             ended_at AS "endedAt",
             ROUND(EXTRACT(EPOCH FROM (COALESCE(ended_at, NOW()) - started_at)))::int AS "durationSec",
             max_accel AS "maxAccel",
             fall_detected AS "fallDetected",
             alcohol_blocks AS "alcoholBlocks"
      FROM ride_sessions
      WHERE ${whereClause}
      ORDER BY started_at DESC
      LIMIT $${pIdx++} OFFSET $${pIdx++}
    `;
    params.push(limit, offset);

    const rowsRes = await query(queryStr, params);

    return {
      data: rowsRes.rows,
      page,
      limit,
      total,
    };
  }

  async getSessionById(id, deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const sRes = await query(
      `SELECT id,
              started_at AS "startedAt",
              ended_at AS "endedAt",
              ROUND(EXTRACT(EPOCH FROM (COALESCE(ended_at, NOW()) - started_at)))::int AS "durationSec",
              max_accel AS "maxAccel",
              fall_detected AS "fallDetected",
              alcohol_blocks AS "alcoholBlocks"
       FROM ride_sessions
       WHERE id = $1 AND device_id = $2`,
      [id, deviceIdPk]
    );

    if (sRes.rows.length === 0) {
      return null;
    }

    const session = sRes.rows[0];

    const eRes = await query(
      `SELECT id,
              type,
              severity,
              message,
              payload,
              session_id AS "sessionId",
              occurred_at AS "occurredAt",
              acknowledged_at AS "acknowledgedAt"
       FROM events
       WHERE session_id = $1
       ORDER BY occurred_at ASC`,
      [id]
    );

    session.events = eRes.rows;
    return session;
  }
}

const sessionService = new SessionService();
module.exports = sessionService;
