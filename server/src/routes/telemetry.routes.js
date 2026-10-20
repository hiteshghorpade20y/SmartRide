const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const { getTelemetry } = require("../controllers/telemetryController");

const router = express.Router();

router.get("/", asyncHandler(getTelemetry));

module.exports = router;
