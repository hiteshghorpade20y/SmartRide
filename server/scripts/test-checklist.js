const WebSocket = require("ws");
const http = require("http");

const DEVICE_KEY = "saferide-secret-key-12345";
const WS_URL = "ws://localhost:4000/device?deviceId=SAFERIDE-01";

function apiPost(path, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = http.request(
      `http://localhost:4000/api${path}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data || "{}") }));
      }
    );
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

function apiGet(path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:4000/api${path}`, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data || "{}") }));
    }).on("error", reject);
  });
}

async function runChecklist() {
  console.log("=== SAFERide End-to-End System Checklist ===");

  // 1. Check Unauthorized Connection (wrong device key)
  console.log("1. Testing Unauthorized WS connection (wrong key)...");
  try {
    const badWs = new WebSocket(WS_URL, { headers: { "x-device-key": "wrong-key" } });
    await new Promise((resolve, reject) => {
      badWs.on("open", () => reject(new Error("Should not connect with wrong key!")));
      badWs.on("error", (err) => {
        console.log("   Received expected connection error:", err.message);
        resolve();
      });
      badWs.on("unexpected-response", (req, res) => {
        console.log(`   Correctly rejected with HTTP ${res.statusCode} Unauthorized!`);
        resolve();
      });
    });
  } catch (err) {
    console.error("   Test 1 failed:", err);
  }

  // 2. Connect valid device
  console.log("2. Connecting valid helmet simulator...");
  const ws = new WebSocket(WS_URL, { headers: { "x-device-key": DEVICE_KEY } });

  await new Promise((resolve, reject) => {
    ws.on("open", resolve);
    ws.on("error", reject);
  });
  console.log("   Helmet simulator connected!");

  // Wait for config push from server
  await new Promise((resolve) => {
    ws.once("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      console.log("   Received initial frame from server:", msg.type, JSON.stringify(msg));
      resolve();
    });
  });

  // 3. Send HELMET_WORN and Telemetry
  console.log("3. Sending HELMET_WORN event and live telemetry frames...");
  ws.send(JSON.stringify({ type: "event", event: "HELMET_WORN", message: "Helmet worn on head", accel: 9.8 }));
  ws.send(
    JSON.stringify({
      type: "telemetry",
      uptimeMs: 12000,
      helmetWorn: true,
      strapLocked: true,
      alcoholAdc: 950,
      alcoholDetected: false,
      accel: 9.82,
      accelPeak: 10.1,
      mpuOk: true,
      monitoring: true,
      relayEnabled: true,
      rearLed: false,
    })
  );

  await new Promise((r) => setTimeout(r, 1000));

  // 4. Verify device status API
  console.log("4. Verifying GET /api/device/status...");
  const statusRes = await apiGet("/device/status");
  console.log("   Status:", {
    online: statusRes.body.online,
    helmetWorn: statusRes.body.telemetry?.helmetWorn,
    relayEnabled: statusRes.body.telemetry?.relayEnabled,
    currentSessionId: statusRes.body.currentSessionId,
  });

  // 5. Send FALL_DETECTED event
  console.log("5. Simulating FALL_DETECTED impact event...");
  ws.send(JSON.stringify({ type: "event", event: "FALL_DETECTED", message: "Impact confirmation triggered", accel: 32.4 }));

  await new Promise((r) => setTimeout(r, 1000));

  const alertStatus = await apiGet("/device/status");
  const alertId = alertStatus.body.activeAlert?.id;
  console.log("   Active alert recorded in server:", {
    alertId,
    type: alertStatus.body.activeAlert?.type,
    accel: alertStatus.body.activeAlert?.payload?.accel,
  });

  // 6. Test Acknowledge Alert API
  console.log(`6. Acknowledging alert #${alertId} via POST /api/events/${alertId}/acknowledge...`);
  const ackRes = await apiPost(`/events/${alertId}/acknowledge`, {});
  console.log("   Acknowledge response:", {
    acknowledgedAt: ackRes.body.acknowledgedAt,
  });

  // 7. Test RESET_ALERT Command API
  console.log("7. Dispatching RESET_ALERT command to helmet...");
  let commandReceivedPromise = new Promise((resolve) => {
    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === "command") {
        console.log("   Helmet received command frame from server:", msg);
        resolve(msg);
      }
    });
  });

  const cmdRes = await apiPost("/device/commands", { command: "RESET_ALERT" });
  console.log("   Command API response:", cmdRes.status, cmdRes.body);
  await commandReceivedPromise;

  // 8. Test Ride Sessions API
  console.log("8. Verifying GET /api/sessions...");
  const sessionsRes = await apiGet("/sessions");
  console.log("   Total sessions:", sessionsRes.body.total, "Latest ride fallDetected:", sessionsRes.body.data[0]?.fallDetected);

  console.log("\n Checklist complete! Closing test simulator.");
  ws.close();
}

runChecklist().catch(console.error);
