const deviceStateService = require("../services/deviceStateService");
const eventService = require("../services/eventService");
const logger = require("../utils/logger");

let ioInstance = null;

function initDashboardGateway(io) {
  ioInstance = io;

  io.on("connection", async (socket) => {
    logger.info({ socketId: socket.id }, "Dashboard client connected to Socket.IO");

    try {
      const status = deviceStateService.getStatus();
      const recentEvents = await eventService.getRecentEvents(10);
      const activeAlert = await eventService.getActiveCriticalAlert();

      if (activeAlert && !status.activeAlert) {
        deviceStateService.setActiveAlert(activeAlert);
        status.activeAlert = activeAlert;
      }

      socket.emit("snapshot", {
        ...status,
        recentEvents,
      });
    } catch (err) {
      logger.error({ err }, "Error preparing initial snapshot for dashboard client");
    }

    socket.on("disconnect", () => {
      logger.info({ socketId: socket.id }, "Dashboard client disconnected");
    });
  });
}

function broadcast(event, payload) {
  if (ioInstance) {
    ioInstance.emit(event, payload);
  }
}

module.exports = {
  initDashboardGateway,
  broadcast,
};
