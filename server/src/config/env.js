const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const env = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: parseInt(process.env.PORT, 10) || 4000,
  DATABASE_URL:
    process.env.DATABASE_URL || "postgres://postgres@localhost:5432/saferide",
  DEVICE_KEY: process.env.DEVICE_KEY || "saferide-secret-key-12345",
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  // CLIENT_ORIGIN may hold several comma-separated URLs,
  // e.g. "https://smartride.vercel.app,http://localhost:5173"
  CLIENT_ORIGINS: (process.env.CLIENT_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean),
  TELEMETRY_STORE_INTERVAL_MS:
    parseInt(process.env.TELEMETRY_STORE_INTERVAL_MS, 10) || 5000,
  DEVICE_OFFLINE_TIMEOUT_MS:
    parseInt(process.env.DEVICE_OFFLINE_TIMEOUT_MS, 10) || 30000,
  DEFAULT_DEVICE_ID: process.env.DEFAULT_DEVICE_ID || "SAFERIDE-01",
};

module.exports = env;
