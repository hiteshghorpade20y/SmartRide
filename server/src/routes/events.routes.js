const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const {
  getEvents,
  getEventById,
  acknowledgeEvent,
} = require("../controllers/eventsController");

const router = express.Router();

router.get("/", asyncHandler(getEvents));
router.get("/:id", asyncHandler(getEventById));
router.post("/:id/acknowledge", asyncHandler(acknowledgeEvent));

module.exports = router;
