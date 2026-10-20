const sessionService = require("../services/sessionService");
const { AppError } = require("../middleware/errorHandler");

const getSessions = async (req, res) => {
  const { page = 1, limit = 20, from, to } = req.query;

  const result = await sessionService.getSessions({
    page: parseInt(page, 10),
    limit: Math.min(parseInt(limit, 10), 100),
    from,
    to,
  });

  res.json(result);
};

const getSessionById = async (req, res) => {
  const { id } = req.params;
  const session = await sessionService.getSessionById(parseInt(id, 10));

  if (!session) {
    throw new AppError("Ride session not found", 404, "NOT_FOUND");
  }

  res.json(session);
};

module.exports = {
  getSessions,
  getSessionById,
};
