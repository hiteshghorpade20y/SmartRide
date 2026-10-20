const { query } = require("../db/pool");

const startTime = Date.now();

const getHealth = async (req, res) => {
  try {
    await query("SELECT 1");
    const uptimeSec = Math.floor((Date.now() - startTime) / 1000);
    res.json({
      status: "ok",
      db: "up",
      uptimeSec,
    });
  } catch (err) {
    res.status(503).json({
      status: "error",
      db: "down",
      error: err.message,
    });
  }
};

module.exports = {
  getHealth,
};
