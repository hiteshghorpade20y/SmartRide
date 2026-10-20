const express = require("express");
const healthRoutes = require("./health.routes");
const deviceRoutes = require("./device.routes");
const telemetryRoutes = require("./telemetry.routes");
const eventsRoutes = require("./events.routes");
const sessionsRoutes = require("./sessions.routes");
const configRoutes = require("./config.routes");
const statsRoutes = require("./stats.routes");

const router = express.Router();

router.use("/health", healthRoutes);
router.use("/device", deviceRoutes);
router.use("/telemetry", telemetryRoutes);
router.use("/events", eventsRoutes);
router.use("/sessions", sessionsRoutes);
router.use("/config", configRoutes);
router.use("/stats", statsRoutes);

module.exports = router;
