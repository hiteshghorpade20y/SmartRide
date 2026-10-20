const { query } = require("../db/pool");
const env = require("../config/env");

class StatsService {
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

  async getSummary(range = "7d", deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);

    const rangeIntervals = {
      "24h": "1 day",
      "7d": "7 days",
      "30d": "30 days",
    };
    const intervalStr = rangeIntervals[range] || "7 days";

    // Query ride session totals
    const sessionRes = await query(
      `SELECT
         COUNT(*)::int AS rides,
         COALESCE(SUM(ROUND(EXTRACT(EPOCH FROM (COALESCE(ended_at, NOW()) - started_at)))), 0)::int AS "totalRideSec",
         COALESCE(SUM(CASE WHEN fall_detected THEN 1 ELSE 0 END), 0)::int AS falls,
         COALESCE(SUM(alcohol_blocks), 0)::int AS "alcoholBlocks",
         COALESCE(MAX(max_accel), 0)::float AS "maxAccel"
       FROM ride_sessions
       WHERE device_id = $1 AND started_at >= NOW() - $2::interval`,
      [deviceIdPk, intervalStr]
    );

    // Query offline events count
    const offlineRes = await query(
      `SELECT COUNT(*)::int AS "offlineEvents"
       FROM events
       WHERE device_id = $1 AND type = 'DEVICE_OFFLINE' AND occurred_at >= NOW() - $2::interval`,
      [deviceIdPk, intervalStr]
    );

    const row = sessionRes.rows[0] || {};
    const offlineRow = offlineRes.rows[0] || {};

    return {
      range,
      rides: row.rides || 0,
      totalRideSec: row.totalRideSec || 0,
      falls: row.falls || 0,
      alcoholBlocks: row.alcoholBlocks || 0,
      maxAccel: row.maxAccel || 0,
      offlineEvents: offlineRow.offlineEvents || 0,
    };
  }
}

const statsService = new StatsService();
module.exports = statsService;
