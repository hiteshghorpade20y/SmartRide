const { query } = require("../db/pool");
const env = require("../config/env");

class ConfigService {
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

  async getConfig(deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const res = await query(
      `SELECT alcohol_limit AS "alcoholLimit",
              impact_limit::float AS "impactLimit",
              impact_confirm_count AS "impactConfirmCount",
              updated_at AS "updatedAt"
       FROM device_config
       WHERE device_id = $1`,
      [deviceIdPk]
    );

    if (res.rows.length === 0) {
      // Seed default row if missing
      await query(
        `INSERT INTO device_config (device_id) VALUES ($1) ON CONFLICT (device_id) DO NOTHING`,
        [deviceIdPk]
      );
      return {
        alcoholLimit: 1800,
        impactLimit: 25.0,
        impactConfirmCount: 3,
        updatedAt: new Date().toISOString(),
      };
    }

    return res.rows[0];
  }

  async updateConfig(updates, deviceId = env.DEFAULT_DEVICE_ID) {
    const deviceIdPk = await this.getDeviceIdPk(deviceId);
    const current = await this.getConfig(deviceId);

    const alcoholLimit =
      updates.alcoholLimit !== undefined ? updates.alcoholLimit : current.alcoholLimit;
    const impactLimit =
      updates.impactLimit !== undefined ? updates.impactLimit : current.impactLimit;
    const impactConfirmCount =
      updates.impactConfirmCount !== undefined
        ? updates.impactConfirmCount
        : current.impactConfirmCount;

    const res = await query(
      `INSERT INTO device_config (device_id, alcohol_limit, impact_limit, impact_confirm_count, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (device_id)
       DO UPDATE SET
         alcohol_limit = EXCLUDED.alcohol_limit,
         impact_limit = EXCLUDED.impact_limit,
         impact_confirm_count = EXCLUDED.impact_confirm_count,
         updated_at = NOW()
       RETURNING alcohol_limit AS "alcoholLimit",
                 impact_limit::float AS "impactLimit",
                 impact_confirm_count AS "impactConfirmCount",
                 updated_at AS "updatedAt"`,
      [deviceIdPk, alcoholLimit, impactLimit, impactConfirmCount]
    );

    return res.rows[0];
  }
}

const configService = new ConfigService();
module.exports = configService;
