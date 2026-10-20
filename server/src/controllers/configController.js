const configService = require("../services/configService");
const { pushConfigToDevice, isDeviceOnline } = require("../ws/deviceGateway");
const { broadcast } = require("../ws/dashboardGateway");

const getConfig = async (req, res) => {
  const config = await configService.getConfig();
  res.json(config);
};

const updateConfig = async (req, res) => {
  const updated = await configService.updateConfig(req.body);

  // Push to device if online
  let pushedToDevice = false;
  if (isDeviceOnline()) {
    pushedToDevice = pushConfigToDevice(updated);
  }

  // Broadcast to all dashboard clients
  broadcast("config:updated", updated);

  res.json({
    ...updated,
    pushedToDevice,
  });
};

module.exports = {
  getConfig,
  updateConfig,
};
