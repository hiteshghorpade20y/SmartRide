const deviceStateService = require("../services/deviceStateService");
const eventService = require("../services/eventService");
const { sendCommandToDevice, isDeviceOnline } = require("../ws/deviceGateway");
const { AppError } = require("../middleware/errorHandler");

const getDeviceStatus = async (req, res) => {
  const status = deviceStateService.getStatus();
  // Ensure we have the latest unacknowledged critical alert if any
  const unackAlert = await eventService.getActiveCriticalAlert();
  if (unackAlert) {
    status.activeAlert = unackAlert;
  }
  res.json(status);
};

const sendCommand = async (req, res) => {
  const { command } = req.body;

  if (!isDeviceOnline()) {
    throw new AppError("Helmet is not connected", 409, "DEVICE_OFFLINE");
  }

  const sent = sendCommandToDevice(command);
  if (!sent) {
    throw new AppError("Failed to deliver command to helmet", 409, "DEVICE_OFFLINE");
  }

  res.status(202).json({ sent: true });
};

module.exports = {
  getDeviceStatus,
  sendCommand,
};
