const eventService = require("../services/eventService");
const deviceStateService = require("../services/deviceStateService");
const { broadcast } = require("../ws/dashboardGateway");
const { AppError } = require("../middleware/errorHandler");

const getEvents = async (req, res) => {
  const { page = 1, limit = 20, type, severity, from, to, unacknowledged } = req.query;

  const result = await eventService.getEvents({
    page: parseInt(page, 10),
    limit: Math.min(parseInt(limit, 10), 100),
    type,
    severity,
    from,
    to,
    unacknowledged,
  });

  res.json(result);
};

const getEventById = async (req, res) => {
  const { id } = req.params;
  const event = await eventService.getEventById(parseInt(id, 10));

  if (!event) {
    throw new AppError("Event not found", 404, "NOT_FOUND");
  }

  res.json(event);
};

const acknowledgeEvent = async (req, res) => {
  const { id } = req.params;
  const eventId = parseInt(id, 10);
  const updated = await eventService.acknowledge(eventId);

  if (!updated) {
    throw new AppError("Event not found", 404, "NOT_FOUND");
  }

  // Clear in-memory active alert if this event was the active alert
  if (
    deviceStateService.activeAlert &&
    deviceStateService.activeAlert.id === eventId
  ) {
    deviceStateService.clearActiveAlert();
  }

  // Socket.IO event push
  broadcast("alert:acknowledged", {
    eventId: updated.id,
    acknowledgedAt: updated.acknowledgedAt,
  });

  res.json(updated);
};

module.exports = {
  getEvents,
  getEventById,
  acknowledgeEvent,
};
