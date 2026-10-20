const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const validate = require("../middleware/validate");
const { configUpdateSchema } = require("../ws/schemas");
const {
  getConfig,
  updateConfig,
} = require("../controllers/configController");

const router = express.Router();

router.get("/", asyncHandler(getConfig));
router.put(
  "/",
  validate({ body: configUpdateSchema }),
  asyncHandler(updateConfig)
);

module.exports = router;
