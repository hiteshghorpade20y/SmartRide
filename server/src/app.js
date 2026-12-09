const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const env = require("./config/env");
const apiRoutes = require("./routes");
const { errorHandler, AppError } = require("./middleware/errorHandler");

const app = express();

// Security middleware
app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_ORIGINS,
    credentials: true,
  })
);

// Body parser
app.use(express.json());

// Rate limiting: 300 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests, please try again later",
        details: [],
      },
    });
  },
});
app.use("/api", limiter);

// Mount API routes
app.use("/api", apiRoutes);

// 404 handler
app.use((req, res, next) => {
  next(new AppError(`Cannot ${req.method} ${req.path}`, 404, "NOT_FOUND"));
});

// Centralized error handler
app.use(errorHandler);

module.exports = app;
