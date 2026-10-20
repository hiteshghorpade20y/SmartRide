# SAFERide Smart Helmet — IoT Dashboard

Real-time web dashboard for the **SAFERide smart helmet** (ESP32 + MPU6050 + MQ-3 + GSM800A).
The helmet streams its state to a backend over **WebSocket (WiFi)**; the backend stores it in **PostgreSQL** and pushes it live to a **React** dashboard over **Socket.IO**.

| Layer     | Technology                                              |
|-----------|---------------------------------------------------------|
| Firmware  | ESP32 (Arduino), `WebSocketsClient`, `ArduinoJson`      |
| Backend   | Node.js, Express, `ws` (device), Socket.IO (browser)    |
| Database  | PostgreSQL 14+ (`pg`, plain SQL migrations)             |
| Frontend  | React (Vite), React Router, TanStack Query, Recharts, `socket.io-client` |

**Scope decisions**

- Device → server: raw **WebSocket over WiFi**
- Server → browser: **Socket.IO**
- **Single rider, single helmet, no login.** The data model keeps a `devices` table so multi-helmet support can be added later without a rewrite.
- GSM SMS alert stays on the helmet as an independent fallback. The website is an *additional* channel, not a replacement.
- GPS is not installed, so there is no location data.

---

## Table of contents

1. [System architecture](#1-system-architecture)
2. [Hardware / firmware changes required](#2-hardware--firmware-changes-required)
3. [Device ↔ server WebSocket protocol](#3-device--server-websocket-protocol)
4. [Database design](#4-database-design)
5. [Backend low-level design](#5-backend-low-level-design)
6. [REST API reference](#6-rest-api-reference)
7. [Socket.IO events (server → dashboard)](#7-socketio-events-server--dashboard)
8. [Frontend low-level design](#8-frontend-low-level-design)
9. [Key flows (sequence diagrams)](#9-key-flows)
10. [Security notes](#10-security-notes)
11. [Project structure](#11-project-structure)
12. [Setup & run](#12-setup--run)
13. [Testing without hardware](#13-testing-without-hardware)
14. [Roadmap](#14-roadmap)

---

## 1. System architecture

```mermaid
flowchart LR
    subgraph Helmet["Helmet (ESP32)"]
        S[Sensors<br/>helmet, strap, MQ-3, MPU6050]
        R[Relay + Rear LED]
        G[GSM800A<br/>SMS fallback]
    end

    subgraph Server["Node.js + Express"]
        DG["Device gateway<br/>(ws) /device"]
        DS[Device state<br/>in-memory]
        SV[Services<br/>telemetry / events / sessions]
        REST[REST API /api/*]
        SIO["Dashboard gateway<br/>(Socket.IO)"]
    end

    DB[(PostgreSQL)]
    UI["React dashboard"]

    S -->|telemetry + events JSON| DG
    DG -->|config, commands| R
    DG --> DS
    DG --> SV
    SV --> DB
    REST --> SV
    SV --> SIO
    DS --> SIO
    SIO -->|live push| UI
    UI -->|HTTP| REST
    G -.->|SMS| Phone((Emergency contact))
```

**Design principles**

- **One Node process** hosts Express, the device WebSocket endpoint and Socket.IO on the same HTTP server and port.
- **Live path is lightweight:** telemetry is validated, kept in memory, and forwarded to browsers. Only a throttled subset is written to Postgres.
- **Events are always persisted immediately** (falls, alcohol blocks, faults).
- **REST for request/response** (history, config, acknowledge). **Socket.IO only for push.**
- The helmet's safety logic (relay cut-off, rear LED, SMS) **never depends on the server**. If WiFi or the backend is down, the helmet behaves exactly as it does today.

---

## 2. Hardware / firmware changes required

### 2.1 ⚠️ Move the MQ-3 pin off GPIO14

On the ESP32, **ADC2 pins cannot be read while WiFi is on**. `GPIO14` is ADC2, so `analogRead(ALCOHOL_PIN)` will fail or return garbage once WiFi starts.

| Signal  | Current | Change to                         |
|---------|---------|-----------------------------------|
| MQ-3 AO | GPIO14 (ADC2) ❌ | **GPIO34 / GPIO35 / GPIO32 (ADC1)** ✅ |

Also, MQ-3 modules output up to ~5 V on AO. Use a voltage divider (e.g. 10k/20k) so the ESP32 ADC pin never sees more than 3.3 V.

### 2.2 Libraries (Arduino Library Manager)

- `WebSockets` by Markus Sattler (Links2004)
- `ArduinoJson` v6 or v7
- Existing: `Adafruit MPU6050`, `Adafruit Unified Sensor`

### 2.3 Make thresholds runtime-configurable

The dashboard can edit thresholds, so change these from `const` to variables:

```cpp
int   alcoholLimit       = 1800;
float impactLimit        = 25.0;
int   impactConfirmCount = 3;
```

### 2.4 Network + WebSocket code (add to the sketch)

```cpp
#include <WiFi.h>
#include <WebSocketsClient.h>
#include <ArduinoJson.h>

const char *WIFI_SSID   = "YOUR_WIFI";
const char *WIFI_PASS   = "YOUR_PASSWORD";
const char *WS_HOST     = "192.168.1.10";      // backend IP / domain
const uint16_t WS_PORT  = 4000;
const char *WS_PATH     = "/device?deviceId=SAFERIDE-01";
const char *DEVICE_KEY  = "change-me";         // must match server DEVICE_KEY

WebSocketsClient ws;
unsigned long lastTelemetry = 0;
float accelPeak = 0;                           // peak since last telemetry send

// previous states for edge detection (events fire on change only)
bool prevHelmet = false, prevStrap = false, prevAlcohol = false;

void onWsEvent(WStype_t type, uint8_t *payload, size_t length)
{
  if (type == WStype_CONNECTED) {
    sendEvent("DEVICE_HELLO", "Connected", 0);
  }
  else if (type == WStype_TEXT) {
    JsonDocument doc;                                   // ArduinoJson v7
    if (deserializeJson(doc, payload, length)) return;

    const char *t = doc["type"];
    if (!t) return;

    if (!strcmp(t, "config")) {
      alcoholLimit       = doc["alcoholLimit"]       | alcoholLimit;
      impactLimit        = doc["impactLimit"]        | impactLimit;
      impactConfirmCount = doc["impactConfirmCount"] | impactConfirmCount;
    }
    else if (!strcmp(t, "command") && !strcmp(doc["command"] | "", "RESET_ALERT")) {
      fallAlertSent = false;
      impactCount   = 0;
      digitalWrite(REAR_LED, LOW);
    }
  }
}

void networkSetup()
{
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS);           // do NOT block waiting for it

  String hdr = String("x-device-key: ") + DEVICE_KEY;
  ws.setExtraHeaders(hdr.c_str());
  ws.begin(WS_HOST, WS_PORT, WS_PATH);
  ws.onEvent(onWsEvent);
  ws.setReconnectInterval(3000);
  ws.enableHeartbeat(15000, 3000, 2);         // ping every 15 s
}

void serviceNetwork() { ws.loop(); }           // call often, also inside waits

void sendTelemetry(bool helmetWorn, bool strapLocked, int alcoholAdc,
                   bool alcoholDetected, float accel, bool monitoring, bool relayOn)
{
  if (!ws.isConnected()) return;

  JsonDocument doc;
  doc["type"]            = "telemetry";
  doc["uptimeMs"]        = millis();
  doc["helmetWorn"]      = helmetWorn;
  doc["strapLocked"]     = strapLocked;
  doc["alcoholAdc"]      = alcoholAdc;
  doc["alcoholDetected"] = alcoholDetected;
  doc["accel"]           = accel;
  doc["accelPeak"]       = accelPeak;
  doc["mpuOk"]           = mpuAvailable;
  doc["monitoring"]      = monitoring;
  doc["relayEnabled"]    = relayOn;
  doc["rearLed"]         = digitalRead(REAR_LED) == HIGH;

  char buf[320];
  size_t n = serializeJson(doc, buf, sizeof(buf));
  ws.sendTXT((uint8_t *)buf, n);
  accelPeak = 0;
}

void sendEvent(const char *event, const char *message, float accel)
{
  if (!ws.isConnected()) return;

  JsonDocument doc;
  doc["type"]    = "event";
  doc["event"]   = event;
  doc["message"] = message;
  doc["accel"]   = accel;

  char buf[256];
  size_t n = serializeJson(doc, buf, sizeof(buf));
  ws.sendTXT((uint8_t *)buf, n);
}
```

### 2.5 Hook points in the existing code

| Where                         | Change |
|-------------------------------|--------|
| `setup()`                     | call `networkSetup()` after `Serial.begin()` |
| `loop()` (top)                | call `serviceNetwork()` |
| after `totalAcceleration` calc | `if (totalAcceleration > accelPeak) accelPeak = totalAcceleration;` |
| `loop()` once per second (next to status print) | `sendTelemetry(...)` |
| `loop()` edge detection       | if `helmetWorn != prevHelmet` → `sendEvent(helmetWorn ? "HELMET_WORN" : "HELMET_REMOVED", ...)`; same for strap (`STRAP_LOCKED`/`STRAP_OPEN`) and alcohol rising edge (`ALCOHOL_BLOCK`); then update `prev*` |
| `setup()` MPU failure branch  | `sendEvent("SENSOR_FAULT", "MPU6050 not found", 0)` once connected |
| `emergencyAlert()`            | **send the WebSocket event first, then the SMS** (see below) |

### 2.6 ⚠️ `sendSMS()` blocks for up to ~25 s

While waiting for the GSM modem, nothing else runs, so the WebSocket would stall, miss heartbeats and the server would show the helmet as offline during an emergency.

Do two things:

```cpp
void emergencyAlert(const char *reason, float peakAccel)
{
  digitalWrite(REAR_LED, HIGH);
  setRelay(false);

  sendEvent("FALL_DETECTED", reason, peakAccel);   // 1) push to dashboard FIRST
  for (int i = 0; i < 5; i++) { serviceNetwork(); delay(10); }

  bool sent = sendSMS(message);                    // 2) then SMS (may take seconds)

  sendEvent("SMS_RESULT", sent ? "SMS sent" : "SMS failed", 0);
}
```

and add `serviceNetwork();` inside both `while (millis() - start < ...)` wait loops in `sendSMS()`.
(Cleaner long-term option: run SMS in a FreeRTOS task pinned to core 0.)

---

## 3. Device ↔ server WebSocket protocol

**Endpoint:** `ws://<host>:4000/device?deviceId=SAFERIDE-01`
**Auth:** HTTP header `x-device-key: <DEVICE_KEY>` on the upgrade request. Wrong/missing key → `401`, socket destroyed.
**Format:** JSON text frames, camelCase, one object per frame. Every message has a `type`.

### 3.1 Device → Server

**`telemetry`** — every 1 s

```json
{
  "type": "telemetry",
  "uptimeMs": 183420,
  "helmetWorn": true,
  "strapLocked": true,
  "alcoholAdc": 1243,
  "alcoholDetected": false,
  "accel": 9.91,
  "accelPeak": 11.2,
  "mpuOk": true,
  "monitoring": true,
  "relayEnabled": true,
  "rearLed": false
}
```

**`event`** — sent on state change / incident

```json
{ "type": "event", "event": "FALL_DETECTED", "message": "Possible fall or strong impact detected", "accel": 31.4 }
```

| `event`          | Severity (assigned by server) | When it fires |
|------------------|-------------------------------|---------------|
| `FALL_DETECTED`  | critical | impact confirmed (`impactCount >= confirm`) |
| `SMS_RESULT`     | info / warning | after SMS attempt (`message` says sent/failed) |
| `ALCOHOL_BLOCK`  | warning  | alcohol rising edge while helmet worn + strap locked |
| `SENSOR_FAULT`   | warning  | MPU6050 missing |
| `HELMET_WORN`    | info     | helmet sensor → worn |
| `HELMET_REMOVED` | info     | helmet sensor → not worn |
| `STRAP_LOCKED`   | info     | strap locked |
| `STRAP_OPEN`     | info     | strap opened |
| `DEVICE_HELLO`   | info     | WebSocket (re)connected |

`DEVICE_ONLINE`, `DEVICE_OFFLINE` and `ALERT_ACKNOWLEDGED` are generated **by the server**, not the device.

### 3.2 Server → Device

**`config`** — pushed on every (re)connect and whenever settings change

```json
{ "type": "config", "alcoholLimit": 1800, "impactLimit": 25.0, "impactConfirmCount": 3 }
```

**`command`** — currently only `RESET_ALERT` (clears `fallAlertSent`, turns off rear LED, re-enables relay logic)

```json
{ "type": "command", "command": "RESET_ALERT" }
```

### 3.3 Connection lifecycle

- Heartbeat: library ping every 15 s. Server also treats **no message for 30 s** (`DEVICE_OFFLINE_TIMEOUT_MS`) as offline.
- Reconnect: client retries every 3 s.
- Only **one** active connection per `deviceId`; a new connection replaces the old one (old socket closed with code `4000`).
- Messages that fail schema validation are dropped and logged; the connection stays open.

---

## 4. Database design

```mermaid
erDiagram
    devices ||--|| device_config : has
    devices ||--o{ ride_sessions : has
    devices ||--o{ telemetry : produces
    devices ||--o{ events : raises
    ride_sessions ||--o{ events : "contains (optional)"
    ride_sessions ||--o{ telemetry : "contains (optional)"

    devices {
        serial id PK
        text device_id UK
        text name
        text firmware_version
        timestamptz last_seen_at
    }
    device_config {
        int device_id PK,FK
        int alcohol_limit
        numeric impact_limit
        int impact_confirm_count
    }
    ride_sessions {
        bigserial id PK
        int device_id FK
        timestamptz started_at
        timestamptz ended_at
        real max_accel
        boolean fall_detected
        int alcohol_blocks
    }
    telemetry {
        bigserial id PK
        int device_id FK
        bigint session_id FK
        timestamptz recorded_at
        boolean helmet_worn
        boolean strap_locked
        int alcohol_adc
        real accel
        real accel_peak
    }
    events {
        bigserial id PK
        int device_id FK
        bigint session_id FK
        event_type type
        event_severity severity
        text message
        jsonb payload
        timestamptz occurred_at
        timestamptz acknowledged_at
    }
```

### 4.1 Migration `server/src/db/migrations/001_init.sql`

```sql
CREATE TYPE event_severity AS ENUM ('info', 'warning', 'critical');

CREATE TYPE event_type AS ENUM (
  'FALL_DETECTED', 'SMS_RESULT', 'ALCOHOL_BLOCK', 'SENSOR_FAULT',
  'HELMET_WORN', 'HELMET_REMOVED', 'STRAP_LOCKED', 'STRAP_OPEN',
  'DEVICE_HELLO', 'DEVICE_ONLINE', 'DEVICE_OFFLINE', 'ALERT_ACKNOWLEDGED'
);

CREATE TABLE devices (
  id               SERIAL PRIMARY KEY,
  device_id        TEXT UNIQUE NOT NULL,                 -- 'SAFERIDE-01'
  name             TEXT NOT NULL DEFAULT 'SAFERide Helmet',
  firmware_version TEXT,
  last_seen_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE device_config (
  device_id            INT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
  alcohol_limit        INT          NOT NULL DEFAULT 1800 CHECK (alcohol_limit BETWEEN 0 AND 4095),
  impact_limit         NUMERIC(5,2) NOT NULL DEFAULT 25.00 CHECK (impact_limit BETWEEN 10 AND 78),
  impact_confirm_count INT          NOT NULL DEFAULT 3    CHECK (impact_confirm_count BETWEEN 1 AND 10),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- MPU6050 is set to +/-8 g (~78.4 m/s^2), so impact_limit above 78 can never trigger.

CREATE TABLE ride_sessions (
  id             BIGSERIAL PRIMARY KEY,
  device_id      INT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at       TIMESTAMPTZ,                            -- NULL while ongoing
  max_accel      REAL NOT NULL DEFAULT 0,
  fall_detected  BOOLEAN NOT NULL DEFAULT false,
  alcohol_blocks INT NOT NULL DEFAULT 0
);
CREATE INDEX idx_sessions_device_started ON ride_sessions (device_id, started_at DESC);
-- at most one open session per device
CREATE UNIQUE INDEX uq_open_session ON ride_sessions (device_id) WHERE ended_at IS NULL;

CREATE TABLE telemetry (
  id              BIGSERIAL PRIMARY KEY,
  device_id       INT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  session_id      BIGINT REFERENCES ride_sessions(id) ON DELETE SET NULL,
  recorded_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  helmet_worn     BOOLEAN NOT NULL,
  strap_locked    BOOLEAN NOT NULL,
  alcohol_adc     INT NOT NULL,
  alcohol_detected BOOLEAN NOT NULL,
  accel           REAL NOT NULL,
  accel_peak      REAL NOT NULL,
  mpu_ok          BOOLEAN NOT NULL,
  monitoring      BOOLEAN NOT NULL,
  relay_enabled   BOOLEAN NOT NULL,
  rear_led        BOOLEAN NOT NULL
);
CREATE INDEX idx_telemetry_device_time ON telemetry (device_id, recorded_at DESC);
CREATE INDEX idx_telemetry_session     ON telemetry (session_id);

CREATE TABLE events (
  id              BIGSERIAL PRIMARY KEY,
  device_id       INT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  session_id      BIGINT REFERENCES ride_sessions(id) ON DELETE SET NULL,
  type            event_type NOT NULL,
  severity        event_severity NOT NULL,
  message         TEXT,
  payload         JSONB NOT NULL DEFAULT '{}',
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at TIMESTAMPTZ
);
CREATE INDEX idx_events_device_time ON events (device_id, occurred_at DESC);
CREATE INDEX idx_events_type        ON events (type);
CREATE INDEX idx_events_unack_crit  ON events (device_id) WHERE severity = 'critical' AND acknowledged_at IS NULL;

-- seed the one helmet
INSERT INTO devices (device_id) VALUES ('SAFERIDE-01');
INSERT INTO device_config (device_id) SELECT id FROM devices WHERE device_id = 'SAFERIDE-01';
```

### 4.2 Write policy (keeps the DB small)

| Data       | Stored when |
|------------|-------------|
| `telemetry`| once per `TELEMETRY_STORE_INTERVAL_MS` (default 5 s) **or** immediately when any boolean state changes. Stored `accel_peak` is the max seen since the last stored row so impacts are never lost. Only while `helmet_worn = true`. |
| `events`   | always, immediately |
| `ride_sessions` | opened when `helmetWorn` goes false→true, closed on true→false (or on offline timeout) |

At ~5 s resolution and ~2 h of riding a day, that is about 1,500 rows/day. A nightly job can delete telemetry older than 90 days; events and sessions are kept.

### 4.3 Example: bucketed history query

```sql
SELECT date_bin($4::interval, recorded_at, TIMESTAMPTZ '2000-01-01') AS bucket,
       max(accel_peak)  AS accel_peak,
       max(alcohol_adc) AS alcohol_adc
FROM   telemetry
WHERE  device_id = $1 AND recorded_at BETWEEN $2 AND $3
GROUP  BY bucket
ORDER  BY bucket;
```

---

## 5. Backend low-level design

### 5.1 Process wiring (`server.js`)

```js
const http = require("http");
const { WebSocketServer } = require("ws");
const { Server: IOServer } = require("socket.io");

const app = require("./app");                       // Express
const httpServer = http.createServer(app);

// 1) Socket.IO for browsers (path /socket.io)
const io = new IOServer(httpServer, { cors: { origin: env.CLIENT_ORIGIN } });

// 2) Raw WebSocket for the helmet (path /device), manual upgrade handling
const wss = new WebSocketServer({ noServer: true });
httpServer.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname !== "/device") return;           // Socket.IO handles its own path
  if (req.headers["x-device-key"] !== env.DEVICE_KEY) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    return socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req, url));
});

initDeviceGateway(wss, io);
initDashboardGateway(io);
httpServer.listen(env.PORT);
```

### 5.2 Modules and responsibilities

| Module | Responsibility |
|--------|----------------|
| `ws/deviceGateway.js` | Accepts helmet connections, validates frames (zod), calls services, sends `config`/`command` frames, runs heartbeat/offline timer |
| `ws/dashboardGateway.js` | On browser connect emits `snapshot`; exposes `broadcast(event, payload)` |
| `ws/schemas.js` | zod schemas for `telemetry` and `event` frames |
| `services/deviceStateService.js` | In-memory state: `{ online, lastSeen, telemetry, activeAlert, sessionId }` |
| `services/telemetryService.js` | Throttled inserts, history queries (bucketed) |
| `services/eventService.js` | Create event (assigns severity), list/filter, acknowledge |
| `services/sessionService.js` | Open/close sessions, update `max_accel` / flags, list sessions |
| `services/configService.js` | Read/update thresholds, push to device |
| `services/statsService.js` | Summary aggregates |
| `controllers/*` | Thin HTTP handlers: parse → call service → respond |
| `middleware/validate.js` | zod validation for `query`, `params`, `body` |
| `middleware/errorHandler.js` | Uniform error JSON |

### 5.3 Device message handling (pseudo-code)

```js
ws.on("message", async (raw) => {
  deviceState.touch();                                   // reset offline timer
  const msg = parse(raw);                                // JSON + zod, drop if invalid

  if (msg.type === "telemetry") {
    const prev = deviceState.telemetry;
    deviceState.set(msg);                                // in-memory
    io.emit("telemetry", { ...msg, receivedAt: now() }); // live, every frame

    await sessionService.handleTransition(prev, msg);    // open/close session
    await sessionService.trackPeak(msg.accelPeak);
    await telemetryService.maybeStore(msg);              // throttled / on change
  }

  if (msg.type === "event") {
    const ev = await eventService.create({
      type: msg.event, message: msg.message,
      payload: { accel: msg.accel }, sessionId: deviceState.sessionId,
    });
    if (ev.type === "FALL_DETECTED") {
      deviceState.setActiveAlert(ev);
      await sessionService.markFall();
    }
    if (ev.type === "ALCOHOL_BLOCK") await sessionService.incAlcoholBlocks();
    io.emit("event:new", ev);
  }
});

ws.on("close", () => markOffline());    // creates DEVICE_OFFLINE event, closes open session
```

### 5.4 Event → severity mapping (`eventService.js`)

```js
const SEVERITY = {
  FALL_DETECTED: "critical",
  SMS_RESULT: "info",           // upgraded to "warning" when message contains "failed"
  ALCOHOL_BLOCK: "warning",
  SENSOR_FAULT: "warning",
  DEVICE_OFFLINE: "warning",
  /* everything else */ default: "info",
};
```

### 5.5 Validation (`ws/schemas.js`)

```js
const telemetrySchema = z.object({
  type: z.literal("telemetry"),
  uptimeMs: z.number().int().nonnegative(),
  helmetWorn: z.boolean(),
  strapLocked: z.boolean(),
  alcoholAdc: z.number().int().min(0).max(4095),
  alcoholDetected: z.boolean(),
  accel: z.number().min(0).max(200),
  accelPeak: z.number().min(0).max(200),
  mpuOk: z.boolean(),
  monitoring: z.boolean(),
  relayEnabled: z.boolean(),
  rearLed: z.boolean(),
});

const eventSchema = z.object({
  type: z.literal("event"),
  event: z.enum(["FALL_DETECTED","SMS_RESULT","ALCOHOL_BLOCK","SENSOR_FAULT",
                 "HELMET_WORN","HELMET_REMOVED","STRAP_LOCKED","STRAP_OPEN","DEVICE_HELLO"]),
  message: z.string().max(200).optional(),
  accel: z.number().optional(),
});
```

### 5.6 Environment variables (`server/.env`)

```
PORT=4000
DATABASE_URL=postgres://saferide:saferide@localhost:5432/saferide
DEVICE_KEY=change-me-to-a-long-random-string
CLIENT_ORIGIN=http://localhost:5173
TELEMETRY_STORE_INTERVAL_MS=5000
DEVICE_OFFLINE_TIMEOUT_MS=30000
DEFAULT_DEVICE_ID=SAFERIDE-01
```

---

## 6. REST API reference

Base URL: `http://localhost:4000/api` · JSON everywhere · timestamps are ISO-8601 UTC.
Because the app is single-helmet, endpoints act on `DEFAULT_DEVICE_ID`; no `deviceId` param is needed.

**Error format**

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "impactLimit must be between 10 and 78", "details": [] } }
```

| Status | Code |
|--------|------|
| 400 | `VALIDATION_ERROR` |
| 404 | `NOT_FOUND` |
| 409 | `DEVICE_OFFLINE` (command needs a connected helmet) |
| 429 | `RATE_LIMITED` |
| 500 | `INTERNAL_ERROR` |

### 6.1 Summary table

| Method | Path | Purpose |
|--------|------|---------|
| GET  | `/api/health` | Liveness + DB check |
| GET  | `/api/device/status` | Current live state, online flag, active alert |
| POST | `/api/device/commands` | Send command to helmet (`RESET_ALERT`) |
| GET  | `/api/telemetry` | Historical telemetry (bucketed) |
| GET  | `/api/events` | Paginated, filterable events |
| GET  | `/api/events/:id` | One event |
| POST | `/api/events/:id/acknowledge` | Mark event acknowledged |
| GET  | `/api/sessions` | Paginated ride list |
| GET  | `/api/sessions/:id` | Ride detail + its events |
| GET  | `/api/config` | Thresholds |
| PUT  | `/api/config` | Update thresholds (pushed to helmet) |
| GET  | `/api/stats/summary` | Dashboard totals for a range |

### 6.2 Details

#### `GET /api/health`
```json
{ "status": "ok", "db": "up", "uptimeSec": 4021 }
```

#### `GET /api/device/status`
```json
{
  "deviceId": "SAFERIDE-01",
  "online": true,
  "lastSeen": "2026-10-20T09:15:02.311Z",
  "telemetry": {
    "helmetWorn": true, "strapLocked": true, "alcoholAdc": 1243, "alcoholDetected": false,
    "accel": 9.91, "accelPeak": 11.2, "mpuOk": true, "monitoring": true,
    "relayEnabled": true, "rearLed": false
  },
  "activeAlert": null,
  "currentSessionId": 42
}
```
`activeAlert` is the unacknowledged `FALL_DETECTED` event object when present.

#### `POST /api/device/commands`
Request `{ "command": "RESET_ALERT" }` → `202 { "sent": true }`. Returns `409 DEVICE_OFFLINE` if the helmet is not connected.

#### `GET /api/telemetry`
| Query | Type | Default | Notes |
|-------|------|---------|-------|
| `from` | ISO date | now − 1 h | |
| `to` | ISO date | now | |
| `bucket` | `raw`, `10s`, `1m`, `5m`, `1h` | `1m` | `raw` limited to 2000 rows |
| `sessionId` | int | – | overrides from/to with the ride's range |

```json
{
  "bucket": "1m",
  "points": [
    { "t": "2026-10-20T09:10:00Z", "accelPeak": 12.4, "alcoholAdc": 1210 },
    { "t": "2026-10-20T09:11:00Z", "accelPeak": 10.1, "alcoholAdc": 1233 }
  ]
}
```

#### `GET /api/events`
| Query | Notes |
|-------|-------|
| `page` (1), `limit` (20, max 100) | pagination |
| `type` | one or comma-separated types |
| `severity` | `info` / `warning` / `critical` |
| `from`, `to` | date range |
| `unacknowledged=true` | only unacked |

```json
{
  "data": [
    {
      "id": 311, "type": "FALL_DETECTED", "severity": "critical",
      "message": "Possible fall or strong impact detected",
      "payload": { "accel": 31.4 }, "sessionId": 42,
      "occurredAt": "2026-10-20T09:14:55Z", "acknowledgedAt": null
    }
  ],
  "page": 1, "limit": 20, "total": 87
}
```

#### `POST /api/events/:id/acknowledge`
→ `200` with the updated event (`acknowledgedAt` set). Also writes an `ALERT_ACKNOWLEDGED` event, clears `activeAlert` and emits `alert:acknowledged` on Socket.IO.
*Acknowledging only marks it in the dashboard. To re-enable the helmet use `POST /api/device/commands` with `RESET_ALERT`.*

#### `GET /api/sessions`
Query: `page`, `limit`, `from`, `to`.
```json
{
  "data": [
    {
      "id": 42, "startedAt": "2026-10-20T08:50:00Z", "endedAt": "2026-10-20T09:30:00Z",
      "durationSec": 2400, "maxAccel": 31.4, "fallDetected": true, "alcoholBlocks": 0
    }
  ],
  "page": 1, "limit": 20, "total": 12
}
```

#### `GET /api/sessions/:id`
Session object + `events: [...]` for that ride. Use `GET /api/telemetry?sessionId=42` for the chart data.

#### `GET /api/config` / `PUT /api/config`
```json
{ "alcoholLimit": 1800, "impactLimit": 25.0, "impactConfirmCount": 3, "updatedAt": "2026-10-20T08:00:00Z" }
```
`PUT` accepts any subset of the three fields. The server persists, then sends a `config` frame to the helmet if online; otherwise the helmet receives it on next connect. Response adds `"pushedToDevice": true|false`.

#### `GET /api/stats/summary?range=7d`
`range` ∈ `24h`, `7d`, `30d`.
```json
{
  "range": "7d",
  "rides": 12,
  "totalRideSec": 21600,
  "falls": 1,
  "alcoholBlocks": 2,
  "maxAccel": 31.4,
  "offlineEvents": 3
}
```

---

## 7. Socket.IO events (server → dashboard)

Connect: `io(VITE_API_URL)` (path `/socket.io`). No auth; the browser is receive-only. All mutations go through REST.

| Event | Payload | Emitted when |
|-------|---------|--------------|
| `snapshot` | same shape as `GET /api/device/status` + `recentEvents: Event[10]` | right after a browser connects |
| `telemetry` | telemetry frame + `receivedAt` | every helmet frame (~1 Hz) |
| `event:new` | event object (same shape as REST) | any new event is stored |
| `device:status` | `{ online: boolean, lastSeen: string }` | helmet connects / disconnects / times out |
| `alert:acknowledged` | `{ eventId: number, acknowledgedAt: string }` | acknowledge endpoint called |
| `config:updated` | config object | `PUT /api/config` succeeded |

---

## 8. Frontend low-level design

### 8.1 Routes

| Path | Page | Content |
|------|------|---------|
| `/` | `DashboardPage` | Live status, alert banner, acceleration chart, recent events |
| `/history` | `HistoryPage` | Time-range telemetry charts + full events table with filters |
| `/rides` | `RidesPage` | Ride list with stats |
| `/rides/:id` | `RideDetailPage` | Ride summary, chart, ride events |
| `/settings` | `SettingsPage` | Edit thresholds |

### 8.2 Component tree

```
<App>
 ├─ <QueryClientProvider>
 ├─ <SocketProvider>                 // owns the socket.io connection
 │   └─ <DeviceStateProvider>        // useReducer: live state from socket events
 │       └─ <Layout>
 │           ├─ <Header>
 │           │    ├─ <ConnectionBadge/>        // helmet online/offline + socket status
 │           │    └─ <NavBar/>
 │           ├─ <AlertBanner/>                 // shown when activeAlert != null
 │           └─ <Routes>
 │               ├─ DashboardPage
 │               │    ├─ <StatusGrid>
 │               │    │    ├─ <HelmetCard/>        // worn / not worn
 │               │    │    ├─ <StrapCard/>         // locked / open
 │               │    │    ├─ <AlcoholCard/>       // gauge: ADC vs limit
 │               │    │    ├─ <ImpactCard/>        // current + peak g-force
 │               │    │    ├─ <RelayCard/>         // ignition enabled / blocked + reason
 │               │    │    └─ <SystemCard/>        // MPU ok, rear LED, uptime, last seen
 │               │    ├─ <LiveAccelChart/>         // last 60 s, with threshold line
 │               │    ├─ <ResetAlertButton/>
 │               │    └─ <EventTimeline limit=10/>
 │               ├─ HistoryPage
 │               │    ├─ <RangePicker/>
 │               │    ├─ <TelemetryChart/>         // accelPeak + alcoholAdc
 │               │    ├─ <EventFilters/>
 │               │    └─ <EventsTable/> + <Pagination/>
 │               ├─ RidesPage
 │               │    ├─ <StatsSummary/>
 │               │    └─ <RideList/> → <RideRow/>
 │               ├─ RideDetailPage
 │               │    ├─ <RideHeader/>
 │               │    ├─ <TelemetryChart/>
 │               │    └─ <EventTimeline/>
 │               └─ SettingsPage
 │                    └─ <ThresholdForm/>
```

### 8.3 Key component contracts

| Component | Props | Notes |
|-----------|-------|-------|
| `ConnectionBadge` | – (reads context) | green = helmet online, yellow = socket up but helmet offline, red = socket down |
| `AlertBanner` | – | full-width red banner for `FALL_DETECTED`; **Acknowledge** button → `POST /events/:id/acknowledge`; plays alert sound once |
| `AlcoholCard` | `value:number`, `limit:number`, `detected:boolean` | progress bar, turns red above limit |
| `ImpactCard` | `accel:number`, `peak:number`, `limit:number` | |
| `RelayCard` | `enabled:boolean`, `reasons:string[]` | reasons computed on the client: helmet off, strap open, alcohol, MPU error, fall alert |
| `LiveAccelChart` | `points:{t:number,v:number}[]`, `limit:number` | Recharts `LineChart` + `ReferenceLine` |
| `EventTimeline` | `events:Event[]`, `limit?:number` | colour by severity |
| `EventsTable` | `filters`, `page`, `onPageChange` | TanStack Query on `/api/events` |
| `ThresholdForm` | – | controlled form, validates ranges, `PUT /api/config` |
| `ResetAlertButton` | – | `POST /api/device/commands` `{command:"RESET_ALERT"}`; disabled if helmet offline |

### 8.4 State management

**Live data → `DeviceStateProvider` (`useReducer`)**
```js
state = {
  socketConnected: false,
  online: false,
  lastSeen: null,
  telemetry: null,
  accelHistory: [],      // ring buffer, last 60 samples {t, v}
  activeAlert: null,
  recentEvents: [],      // newest first, max 10
}
```

| Socket event | Reducer action |
|--------------|----------------|
| `connect` / `disconnect` | `SOCKET_UP` / `SOCKET_DOWN` |
| `snapshot` | `HYDRATE` (replace everything) |
| `telemetry` | `TELEMETRY` (set + push to `accelHistory`) |
| `event:new` | `EVENT_NEW` (prepend; if `FALL_DETECTED` set `activeAlert`) |
| `device:status` | `DEVICE_STATUS` |
| `alert:acknowledged` | `ALERT_ACK` (clear `activeAlert`) |

**Server data → TanStack Query**

| Query key | Endpoint | Used in |
|-----------|----------|---------|
| `['events', filters, page]` | `GET /api/events` | EventsTable |
| `['telemetry', range, bucket]` | `GET /api/telemetry` | TelemetryChart |
| `['sessions', page]` | `GET /api/sessions` | RideList |
| `['session', id]` | `GET /api/sessions/:id` | RideDetailPage |
| `['config']` | `GET /api/config` | ThresholdForm |
| `['stats', range]` | `GET /api/stats/summary` | StatsSummary |

Mutations: `acknowledgeEvent`, `sendCommand`, `updateConfig` (on success invalidate `['config']` / `['events']`).

### 8.5 Hooks

| Hook | Purpose |
|------|---------|
| `useSocket()` | Returns the shared socket instance |
| `useDeviceState()` | Returns `[state, dispatch]` from context |
| `useEvents(filters, page)` | Query wrapper |
| `useTelemetryHistory(range, bucket)` | Query wrapper |
| `useConfig()` | Query + `updateConfig` mutation |

### 8.6 API client (`client/src/api/client.js`)

```js
import axios from "axios";
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL + "/api" });

export const getStatus     = () => api.get("/device/status").then(r => r.data);
export const getEvents     = (params) => api.get("/events", { params }).then(r => r.data);
export const ackEvent      = (id) => api.post(`/events/${id}/acknowledge`).then(r => r.data);
export const sendCommand   = (command) => api.post("/device/commands", { command });
export const getTelemetry  = (params) => api.get("/telemetry", { params }).then(r => r.data);
export const getSessions   = (params) => api.get("/sessions", { params }).then(r => r.data);
export const getSession    = (id) => api.get(`/sessions/${id}`).then(r => r.data);
export const getConfig     = () => api.get("/config").then(r => r.data);
export const putConfig     = (body) => api.put("/config", body).then(r => r.data);
export const getSummary    = (range) => api.get("/stats/summary", { params: { range } }).then(r => r.data);
```

### 8.7 UI rules

- **Offline helmet:** all status cards grey out and show "Last seen 2 min ago" using `lastSeen`.
- **Relay reason logic** (mirrors firmware): blocked if `!helmetWorn`, `!strapLocked`, `alcoholDetected`, `!mpuOk`, or `activeAlert`.
- **Critical alert:** banner stays until acknowledged, even after page reload (it is restored from `snapshot.activeAlert`).
- Set `document.title` to `🚨 FALL DETECTED` while an alert is active.

---

## 9. Key flows

### 9.1 Fall detection

```mermaid
sequenceDiagram
    participant H as Helmet (ESP32)
    participant S as Node server
    participant DB as PostgreSQL
    participant UI as React dashboard
    participant P as Emergency phone

    H->>H: 3 consecutive readings > impactLimit
    H->>H: Rear LED ON, relay OFF
    H->>S: WS event FALL_DETECTED (accel)
    S->>DB: INSERT events (critical)
    S->>DB: UPDATE ride_sessions SET fall_detected
    S-->>UI: Socket.IO event:new
    UI->>UI: Show AlertBanner + sound
    H->>P: SMS via GSM800A (blocking, several s)
    H->>S: WS event SMS_RESULT
    S-->>UI: Socket.IO event:new
    UI->>S: POST /api/events/311/acknowledge
    S->>DB: UPDATE events SET acknowledged_at
    S-->>UI: Socket.IO alert:acknowledged
    UI->>S: POST /api/device/commands RESET_ALERT
    S->>H: WS command RESET_ALERT
    H->>H: fallAlertSent=false, LED OFF
```

### 9.2 Dashboard load

```mermaid
sequenceDiagram
    participant UI as React
    participant S as Server
    UI->>S: Socket.IO connect
    S-->>UI: snapshot (state + last 10 events + activeAlert)
    loop every ~1 s while helmet online
        S-->>UI: telemetry
    end
    UI->>S: GET /api/events, /api/stats/summary (TanStack Query)
```

### 9.3 Helmet reconnect

1. Helmet connects → server validates key → registers connection.
2. Server sends `config` (from DB) → helmet applies thresholds.
3. Server creates `DEVICE_ONLINE`, emits `device:status {online:true}`.
4. On disconnect / 30 s silence → `DEVICE_OFFLINE` event, open session closed, `device:status {online:false}`.

---

## 10. Security notes

You chose **no login**, so the dashboard and REST API are open to anyone who can reach the server. Practical mitigations:

- Run on a **LAN, VPN or Tailscale**, or put it behind a reverse proxy with Basic Auth. Do not expose it openly on the internet as-is.
- The helmet endpoint is protected by **`DEVICE_KEY`**; use a long random value and keep it out of git.
- `PUT /api/config` and `POST /api/device/commands` can change safety thresholds. If the app ever becomes public, add auth to these first.
- Use `helmet` (Express), strict `cors` (`CLIENT_ORIGIN`), `express-rate-limit`, and parameterised queries only (`pg` placeholders).
- Use `wss://` (TLS via reverse proxy) if the backend is not on your local network. `WebSocketsClient::beginSSL` is available on the ESP32.
- The emergency phone number lives **only in firmware** and is never sent to the server or exposed by the API.

---

## 11. Project structure

```
saferide/
├── README.md
├── docker-compose.yml                 # Postgres (+ optional pgAdmin)
├── firmware/
│   └── saferide_helmet/saferide_helmet.ino
├── server/
│   ├── package.json
│   ├── .env.example
│   ├── scripts/
│   │   ├── migrate.js                 # runs db/migrations/*.sql in order
│   │   └── simulate-device.js         # fake helmet for testing
│   └── src/
│       ├── server.js                  # http + ws + socket.io wiring
│       ├── app.js                     # Express app, middleware, routes
│       ├── config/env.js
│       ├── db/
│       │   ├── pool.js
│       │   └── migrations/001_init.sql
│       ├── routes/
│       │   ├── index.js
│       │   ├── health.routes.js
│       │   ├── device.routes.js
│       │   ├── telemetry.routes.js
│       │   ├── events.routes.js
│       │   ├── sessions.routes.js
│       │   ├── config.routes.js
│       │   └── stats.routes.js
│       ├── controllers/               # one per route file
│       ├── services/
│       │   ├── deviceStateService.js
│       │   ├── telemetryService.js
│       │   ├── eventService.js
│       │   ├── sessionService.js
│       │   ├── configService.js
│       │   └── statsService.js
│       ├── ws/
│       │   ├── deviceGateway.js
│       │   ├── dashboardGateway.js
│       │   └── schemas.js
│       ├── middleware/
│       │   ├── validate.js
│       │   └── errorHandler.js
│       └── utils/{logger.js, asyncHandler.js}
└── client/
    ├── package.json
    ├── .env.example                   # VITE_API_URL=http://localhost:4000
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── api/client.js
        ├── context/{SocketProvider.jsx, DeviceStateProvider.jsx, deviceReducer.js}
        ├── hooks/{useSocket.js, useDeviceState.js, useEvents.js, useTelemetryHistory.js, useConfig.js}
        ├── pages/{DashboardPage, HistoryPage, RidesPage, RideDetailPage, SettingsPage}.jsx
        ├── components/
        │   ├── layout/{Layout, Header, NavBar, ConnectionBadge, AlertBanner}.jsx
        │   ├── status/{StatusGrid, HelmetCard, StrapCard, AlcoholCard, ImpactCard, RelayCard, SystemCard}.jsx
        │   ├── charts/{LiveAccelChart, TelemetryChart}.jsx
        │   ├── events/{EventTimeline, EventsTable, EventFilters}.jsx
        │   ├── rides/{RideList, RideRow, RideHeader, StatsSummary}.jsx
        │   └── common/{Pagination, Spinner, SeverityBadge}.jsx
        └── utils/{format.js, constants.js}
```

---

## 12. Setup & run

**Prerequisites:** Node 20+, Docker (or a local Postgres 14+), Arduino IDE / PlatformIO.

```bash
# 1. Database
docker compose up -d db

# 2. Backend
cd server
cp .env.example .env            # set DEVICE_KEY etc.
npm install
npm run migrate
npm run dev                     # http://localhost:4000

# 3. Frontend
cd ../client
cp .env.example .env
npm install
npm run dev                     # http://localhost:5173
```

`docker-compose.yml`
```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: saferide
      POSTGRES_PASSWORD: saferide
      POSTGRES_DB: saferide
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
volumes:
  pgdata:
```

**Server dependencies:** `express ws socket.io pg zod cors helmet express-rate-limit dotenv pino`
**Client dependencies:** `react react-dom react-router-dom @tanstack/react-query axios socket.io-client recharts date-fns`

**Flashing the helmet**
1. Apply the changes from [section 2](#2-hardware--firmware-changes-required) (move MQ-3 to ADC1).
2. Set `WIFI_SSID`, `WIFI_PASS`, `WS_HOST` (your computer's LAN IP, not `localhost`), `DEVICE_KEY`.
3. Upload, open Serial Monitor at 115200, and confirm the server logs `device connected: SAFERIDE-01`.

---

## 13. Testing without hardware

`server/scripts/simulate-device.js` should open a WebSocket to `/device` with the `x-device-key` header and:

- send a `telemetry` frame every second (random walk on `alcoholAdc`, `accel ≈ 9.8`)
- send `HELMET_WORN` at start
- on key press: `f` → `FALL_DETECTED`, `a` → `ALCOHOL_BLOCK`, `r` → `HELMET_REMOVED`
- log any `config` / `command` frames received

Quick manual check with `wscat`:

```bash
npx wscat -c "ws://localhost:4000/device?deviceId=SAFERIDE-01" -H "x-device-key: change-me"
> {"type":"event","event":"FALL_DETECTED","message":"test","accel":31.4}
```

Checklist:
- [ ] Dashboard shows helmet online within 1 s of connecting
- [ ] Killing the simulator flips the badge to offline within ~30 s and writes `DEVICE_OFFLINE`
- [ ] Fall event shows the banner, survives a page refresh, and clears on acknowledge
- [ ] Changing a threshold in Settings reaches the simulator as a `config` frame
- [ ] A second device connection with the same `deviceId` replaces the first
- [ ] A wrong `x-device-key` gets `401`

---

## 14. Roadmap

- GPS module and map view; include coordinates in the fall SMS and event payload
- Login + multiple riders / helmets (the schema already has `devices`)
- Web push / Telegram notification on `FALL_DETECTED`
- OTA firmware updates through the same WebSocket
- Move SMS to a FreeRTOS task so telemetry never pauses
- Calibration wizard for the MQ-3 threshold from the dashboard