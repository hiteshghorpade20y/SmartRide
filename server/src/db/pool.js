const { Pool } = require("pg");
const env = require("../config/env");
const logger = require("../utils/logger");

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

pool.on("error", (err) => {
  logger.error({ err }, "Unexpected error on idle PostgreSQL client");
});

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
};
