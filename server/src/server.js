const http = require("http");
const { WebSocketServer } = require("ws");
const { Server: IOServer } = require("socket.io");

const app = require("./app");
const env = require("./config/env");
const logger = require("./utils/logger");
const { pool } = require("./db/pool");
const { initDashboardGateway, broadcast } = require("./ws/dashboardGateway");
const { initDeviceGateway } = require("./ws/deviceGateway");

const httpServer = http.createServer(app);

// 1) Socket.IO for browser clients
const io = new IOServer(httpServer, {
  cors: {
    origin: [...env.CLIENT_ORIGINS, "http://localhost:5173", "http://127.0.0.1:5173"],
    methods: ["GET", "POST", "PUT"],
    credentials: true,
  },
});

// 2) Raw WebSocket server for device connections
const wss = new WebSocketServer({ noServer: true });

httpServer.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (url.pathname !== "/device") {
    // Socket.IO handles its own upgrades on /socket.io
    return;
  }

  const deviceKey = req.headers["x-device-key"];
  if (deviceKey !== env.DEVICE_KEY) {
    logger.warn({ ip: req.socket.remoteAddress, deviceKey }, "Unauthorized device connection attempt rejected (401)");
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    return socket.destroy();
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req, url);
  });
});

// Initialize gateways
initDeviceGateway(wss, broadcast);
initDashboardGateway(io);

// Start listening
httpServer.listen(env.PORT, () => {
  logger.info(`SAFERide server running on port ${env.PORT}`);
  logger.info(`REST API base: http://localhost:${env.PORT}/api`);
  logger.info(`Device WS endpoint: ws://localhost:${env.PORT}/device?deviceId=${env.DEFAULT_DEVICE_ID}`);
  logger.info(`Dashboard Socket.IO enabled for origins: ${env.CLIENT_ORIGINS.join(", ")}`);
});

// Graceful shutdown
const shutdown = async () => {
  logger.info("Graceful shutdown initiated...");
  wss.close();
  io.close();
  httpServer.close(async () => {
    logger.info("HTTP server closed.");
    try {
      await pool.end();
      logger.info("Database pool closed.");
    } catch (err) {
      logger.error({ err }, "Error closing database pool");
    }
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
