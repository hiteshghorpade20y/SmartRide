const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const validate = require("../middleware/validate");
const { commandSchema } = require("../ws/schemas");
const { getDeviceStatus, sendCommand } = require("../controllers/deviceController");

const router = express.Router();

router.get("/status", asyncHandler(getDeviceStatus));
router.post(
  "/commands",
  validate({ body: commandSchema }),
  asyncHandler(sendCommand)
);

module.exports = router;
