const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const {
  getSessions,
  getSessionById,
} = require("../controllers/sessionsController");

const router = express.Router();

router.get("/", asyncHandler(getSessions));
router.get("/:id", asyncHandler(getSessionById));

module.exports = router;
