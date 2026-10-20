const logger = require("../utils/logger");

class AppError extends Error {
  constructor(message, statusCode = 500, code = "INTERNAL_ERROR", details = []) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
  }

  logger.error({ err, path: req.path, method: req.method }, "Unhandled server error");

  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "An internal server error occurred",
      details: [],
    },
  });
};

module.exports = {
  AppError,
  errorHandler,
};
