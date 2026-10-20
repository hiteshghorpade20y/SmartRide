const telemetryService = require("../services/telemetryService");

const getTelemetry = async (req, res) => {
  const { from, to, bucket = "1m", sessionId } = req.query;
  const result = await telemetryService.getTelemetryHistory({
    from,
    to,
    bucket,
    sessionId: sessionId ? parseInt(sessionId, 10) : undefined,
  });
  res.json(result);
};

module.exports = {
  getTelemetry,
};
