const WebSocket = require("ws");
const readline = require("readline");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const PORT = process.env.PORT || 4000;
const DEVICE_KEY = process.env.DEVICE_KEY || "saferide-secret-key-12345";
const DEVICE_ID = process.env.DEFAULT_DEVICE_ID || "SAFERIDE-01";
const WS_URL = `ws://localhost:${PORT}/device?deviceId=${DEVICE_ID}`;

console.log("==================================================");
console.log("     SAFERide Smart Helmet - Virtual Simulator    ");
console.log("==================================================");
console.log(`Connecting to: ${WS_URL}`);
console.log(`Using Key:     ${DEVICE_KEY}`);
console.log("\nInteractive Controls:");
console.log("  [f] -> Trigger FALL_DETECTED event (impact alert)");
console.log("  [a] -> Trigger ALCOHOL_BLOCK event (intoxication alert)");
console.log("  [r] -> Toggle Helmet Worn (worn <-> removed)");
console.log("  [s] -> Toggle Chin Strap (locked <-> open)");
console.log("  [q] -> Quit simulator");
console.log("--------------------------------------------------\n");

const ws = new WebSocket(WS_URL, {
  headers: {
    "x-device-key": DEVICE_KEY,
  },
});

let uptimeMs = 0;
let helmetWorn = true;
let strapLocked = true;
let alcoholAdc = 920;
let alcoholDetected = false;
let accel = 9.81;
let accelPeak = 9.81;
let mpuOk = true;
let monitoring = true;
let relayEnabled = true;
let rearLed = false;
let fallActive = false;

let alcoholLimit = 1800;
let impactLimit = 25.0;

ws.on("open", () => {
  console.log(" Connected to backend device gateway!");

  // Send DEVICE_HELLO
  sendEvent("DEVICE_HELLO", "Simulator connected to server", 0);

  // Send HELMET_WORN
  sendEvent("HELMET_WORN", "Helmet detected on head", 0);

  // Stream telemetry every 1 second
  setInterval(() => {
    uptimeMs += 1000;

    // Normal sensor noise
    if (!alcoholDetected) {
      alcoholAdc = Math.max(700, Math.min(1400, Math.round(alcoholAdc + (Math.random() - 0.5) * 40)));
    } else {
      alcoholAdc = Math.max(1900, Math.min(3200, Math.round(alcoholAdc + (Math.random() - 0.5) * 50)));
    }

    const accelJitter = (Math.random() - 0.5) * 0.4;
    accel = parseFloat((9.81 + accelJitter).toFixed(2));
    if (accel > accelPeak) {
      accelPeak = accel;
    }

    // Safety logic mirroring firmware
    relayEnabled = helmetWorn && strapLocked && !alcoholDetected && mpuOk && !fallActive;

    const telemetry = {
      type: "telemetry",
      uptimeMs,
      helmetWorn,
      strapLocked,
      alcoholAdc,
      alcoholDetected,
      accel,
      accelPeak,
      mpuOk,
      monitoring,
      relayEnabled,
      rearLed,
    };

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(telemetry));
      process.stdout.write(`\r[Telemetry] Accel: ${accel}m/s² | MQ3: ${alcoholAdc} | Worn: ${helmetWorn} | Strap: ${strapLocked} | Relay: ${relayEnabled ? "ON" : "OFF"}`);
    }

    accelPeak = accel;
  }, 1000);
});

function sendEvent(event, message, eventAccel = 0) {
  if (ws.readyState === WebSocket.OPEN) {
    const payload = {
      type: "event",
      event,
      message,
      accel: eventAccel,
    };
    ws.send(JSON.stringify(payload));
    console.log(`\n Event Sent: [${event}] -> "${message}" (accel: ${eventAccel})`);
  }
}

ws.on("message", (data) => {
  try {
    const msg = JSON.parse(data.toString());
    console.log("\n Received from server:", JSON.stringify(msg, null, 2));

    if (msg.type === "config") {
      alcoholLimit = msg.alcoholLimit || alcoholLimit;
      impactLimit = msg.impactLimit || impactLimit;
      console.log(`  Updated thresholds: alcoholLimit=${alcoholLimit}, impactLimit=${impactLimit}`);
    } else if (msg.type === "command") {
      if (msg.command === "RESET_ALERT") {
        console.log("  Executing RESET_ALERT: Rear LED OFF, Fall alert cleared.");
        fallActive = false;
        rearLed = false;
      }
    }
  } catch (err) {
    console.error("Error parsing message from server:", err);
  }
});

ws.on("close", (code, reason) => {
  console.log(`\n⚠️ Device WebSocket disconnected (Code: ${code}, Reason: ${reason})`);
  process.exit(0);
});

ws.on("error", (err) => {
  console.error("\n❌ WebSocket error:", err.message);
});

// Setup keyboard interactivity
if (process.stdin.isTTY) {
  readline.emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);

  process.stdin.on("keypress", (str, key) => {
    if (key.ctrl && key.name === "c") {
      process.exit();
    }

    const char = str.toLowerCase();

    if (char === "f") {
      fallActive = true;
      rearLed = true;
      const peak = parseFloat((impactLimit + 6.5 + Math.random() * 5).toFixed(1));
      console.log(`\n💥 SIMULATING IMPACT / FALL! (Accel: ${peak} m/s²)`);
      sendEvent("FALL_DETECTED", "Possible fall or strong impact detected", peak);

      setTimeout(() => {
        sendEvent("SMS_RESULT", "SMS sent to emergency contact", 0);
      }, 1500);
    } else if (char === "a") {
      alcoholDetected = !alcoholDetected;
      if (alcoholDetected) {
        alcoholAdc = alcoholLimit + 350;
        console.log(`\n🍷 ALCOHOL DETECTED! ADC=${alcoholAdc} > Limit=${alcoholLimit}`);
        sendEvent("ALCOHOL_BLOCK", "Alcohol vapor detected above safety threshold", 0);
      } else {
        alcoholAdc = 950;
        console.log(`\n Alcohol cleared. ADC=${alcoholAdc}`);
      }
    } else if (char === "r") {
      helmetWorn = !helmetWorn;
      console.log(`\n Helmet worn state changed to: ${helmetWorn}`);
      sendEvent(
        helmetWorn ? "HELMET_WORN" : "HELMET_REMOVED",
        helmetWorn ? "Helmet worn on head" : "Helmet taken off",
        0
      );
    } else if (char === "s") {
      strapLocked = !strapLocked;
      console.log(`\n Chin strap state changed to: ${strapLocked}`);
      sendEvent(
        strapLocked ? "STRAP_LOCKED" : "STRAP_OPEN",
        strapLocked ? "Chin strap locked" : "Chin strap unbuckled",
        0
      );
    } else if (char === "q") {
      console.log("\nExiting simulator...");
      process.exit(0);
    }
  });
}
