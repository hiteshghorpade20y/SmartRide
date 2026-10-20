const { query } = require("../db/pool");
const env = require("../config/env");
const logger = require("../utils/logger");

const SEVERITY_MAP = {
  FALL_DETECTED: "critical",
  ALCOHOL_BLOCK: "warning",
  SENSOR_FAULT: "warning",
  DEVICE_OFFLINE: "warning",
};

class EventService {
  resolveSeverity(type, message) {
    if (type === "SMS_RESULT") {
      if (message && message.toLowerCase().includes("fail")) {
        return "warning";
      }
      return "info";
    }
    return SEVERITY_MAP[type] || "info";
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

  async create({ type, message = null, payload = {}, sessionId = null, deviceId = env.DEFAULT_DEVICE_ID }) {
    const severity = this.resolveSeverity(type, message);
    const deviceIdPk = await this.getDeviceIdPk(deviceId);

    const res = await query(
      `INSERT INTO events (device_id, session_id, type, severity, message, payload, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING id, type, severity, message, payload, session_id AS "sessionId", occurred_at AS "occurredAt", acknowledged_at AS "acknowledgedAt"`,
      [deviceIdPk, sessionId, type, severity, message, JSON.stringify(payload)]
    );

    const event = res.rows[0];
    logger.info({ eventId: event.id, type, severity }, "Event recorded");
    return event;
  }

  async getEvents({
    page = 1,
    limit = 20,
    type,
    severity,
    from,
    to,
    unacknowledged,
    deviceId = env.DEFAULT_DEVICE_ID,
  }) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const offset = (page - 1) * limit;

    let whereConditions = ["device_id = $1"];
    let params = [deviceIdPk];
    let pIdx = 2;

    if (type) {
      const types = type.split(",").map((t) => t.trim());
      whereConditions.push(`type = ANY($${pIdx++})`);
      params.push(types);
    }
    if (severity) {
      whereConditions.push(`severity = $${pIdx++}`);
      params.push(severity);
    }
    if (from) {
      whereConditions.push(`occurred_at >= $${pIdx++}`);
      params.push(from);
    }
    if (to) {
      whereConditions.push(`occurred_at <= $${pIdx++}`);
      params.push(to);
    }
    if (unacknowledged === "true" || unacknowledged === true) {
      whereConditions.push(`acknowledged_at IS NULL`);
    }

    const whereClause = whereConditions.join(" AND ");

    const countRes = await query(
      `SELECT COUNT(*)::int AS total FROM events WHERE ${whereClause}`,
      params
    );
    const total = countRes.rows[0].total;

    const queryStr = `
      SELECT id, type, severity, message, payload,
             session_id AS "sessionId",
             occurred_at AS "occurredAt",
             acknowledged_at AS "acknowledgedAt"
      FROM events
      WHERE ${whereClause}
      ORDER BY occurred_at DESC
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

  async getEventById(id, deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const res = await query(
      `SELECT id, type, severity, message, payload,
              session_id AS "sessionId",
              occurred_at AS "occurredAt",
              acknowledged_at AS "acknowledgedAt"
       FROM events
       WHERE id = $1 AND device_id = $2`,
      [id, deviceIdPk]
    );
    return res.rows[0] || null;
  }

  async acknowledge(id, deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const res = await query(
      `UPDATE events
       SET acknowledged_at = NOW()
       WHERE id = $1 AND device_id = $2
       RETURNING id, type, severity, message, payload,
                 session_id AS "sessionId",
                 occurred_at AS "occurredAt",
                 acknowledged_at AS "acknowledgedAt"`,
      [id, deviceIdPk]
    );

    if (res.rows.length === 0) {
      return null;
    }

    const updatedEvent = res.rows[0];

    // Log the ALERT_ACKNOWLEDGED event
    await this.create({
      type: "ALERT_ACKNOWLEDGED",
      message: `Alert #${id} acknowledged`,
      payload: { originalEventId: id, originalType: updatedEvent.type },
      sessionId: updatedEvent.sessionId,
      deviceId,
    });

    return updatedEvent;
  }

  async getRecentEvents(limit = 10, deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const res = await query(
      `SELECT id, type, severity, message, payload,
              session_id AS "sessionId",
              occurred_at AS "occurredAt",
              acknowledged_at AS "acknowledgedAt"
       FROM events
       WHERE device_id = $1
       ORDER BY occurred_at DESC
       LIMIT $2`,
      [deviceIdPk, limit]
    );
    return res.rows;
  }

  async getActiveCriticalAlert(deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const res = await query(
      `SELECT id, type, severity, message, payload,
              session_id AS "sessionId",
              occurred_at AS "occurredAt",
              acknowledged_at AS "acknowledgedAt"
       FROM events
       WHERE device_id = $1 AND type = 'FALL_DETECTED' AND acknowledged_at IS NULL
       ORDER BY occurred_at DESC
       LIMIT 1`,
      [deviceIdPk]
    );
    return res.rows[0] || null;
  }
}

const eventService = new EventService();
module.exports = eventService;
