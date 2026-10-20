const statsService = require("../services/statsService");

const getSummary = async (req, res) => {
  const { range = "7d" } = req.query;
  const summary = await statsService.getSummary(range);
  res.json(summary);
};

module.exports = {
  getSummary,
};
