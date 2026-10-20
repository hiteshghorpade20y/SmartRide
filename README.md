# 🛡️ SAFERide — Smart Helmet & Real-Time IoT Cockpit

<div align="center">

![SAFERide Banner](https://img.shields.io/badge/SAFERide-Smart%20Helmet%20IoT-06b6d4?style=for-the-badge&logo=shield&logoColor=white)
<br/>

[![React](https://img.shields.io/badge/React-18-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.x-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-316192?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![ESP32](https://img.shields.io/badge/ESP32-WROOM--32-E7352C?style=flat-square&logo=espressif&logoColor=white)](https://espressif.com/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-Real--Time-010101?style=flat-square&logo=socketdotio&logoColor=white)](https://socket.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

<p align="center">
  <strong>An Intelligent Two-Wheeler Safety & Accident Prevention Ecosystem</strong><br/>
  Real-time bi-directional telemetry • Crash & Fall Detection • Alcohol Interlock • Emergency SMS Fallback • Cyber Cockpit Dashboard
</p>

[Quick Start](#-quick-start) • [System Architecture](#-system-architecture) • [Features](#-key-features) • [Hardware Wiring](#-hardware-assembly) • [Simulator](#-testing-without-hardware-simulator) • [Complete Setup Guide (STEPS.md)](./STEPS.md)

</div>

---

## 🌟 Key Features

- **🏍️ Ignition Interlock System:** Motor ignition is automatically cut off unless the helmet is detected on the head, the chin strap is buckled, no alcohol vapor is detected, and the accelerometer is operational.
- **🚨 Intelligent Crash & Fall Detection:** Debounced high-g impact detection (>25 m/s² / ~2.5g) using MPU6050 with automatic safety latching and instant audio-visual alarms.
- **🍷 MQ-3 Alcohol Vapor Sensing:** Continuous 12-bit ADC monitoring with dynamic threshold alerts.
- **📡 Dual-Channel Emergency Alerting:**
  1. **WebSocket & Socket.IO:** Instant real-time push to the web dashboard before any blocking network delays.
  2. **SIM800A GSM Modem:** Automated SMS fallback directly to emergency contacts even with zero Wi-Fi signal.
- **⚡ Cyber Cockpit Dashboard:** Built with React 18, Vite, and Recharts—featuring 60s live motion graphing, emergency banner with synthesized audio siren, ride session tracking, and historical audit.
- **⚙️ Dynamic Over-The-Air Threshold Configuration:** Adjust alcohol sensitivity and impact parameters directly from the web settings; pushed live to the helmet over WebSockets.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Helmet["Helmet (ESP32)"]
        S[Sensors<br/>Touch, Strap, MQ-3, MPU6050]
        R[Relay + Rear Warning LED]
        G[GSM800A<br/>SMS Fallback]
    end

    subgraph Server["Node.js + Express (Port 4000)"]
        DG["Device Gateway<br/>(ws) /device"]
        DS[In-Memory State<br/>telemetry, activeAlert, session]
        SV[Services<br/>sessions, events, telemetry, config]
        REST[REST API<br/>/api/*]
        SIO["Dashboard Gateway<br/>(Socket.IO) /socket.io"]
    end

    DB[(Local PostgreSQL 16<br/>Database: saferide)]
    UI["React Cockpit Dashboard<br/>(Port 5173)"]

    S -->|1 Hz telemetry + events| DG
    DG -->|threshold config, RESET_ALERT| R
    DG --> DS
    DG --> SV
    SV --> DB
    REST --> SV
    SV --> SIO
    DS --> SIO
    SIO -->|live push| UI
    UI -->|HTTP requests| REST
    G -.->|Emergency SMS| Phone((Emergency Contact))
```

### 🎯 Key Design Highlights
- **Single Process Efficiency:** Unified HTTP server hosting Express REST endpoints, the raw device WebSocket endpoint (`/device`), and browser Socket.IO (`/socket.io`) on port `4000`.
- **Fail-Safe Independence:** The helmet's physical safety logic (relay cut-off, rear LED, and SMS alert) **never depends on server availability**. If Wi-Fi is disconnected, the helmet operates autonomously.
- **Zero-Docker Native Run:** Runs natively on local Node.js and PostgreSQL 16 with pure SQL migrations.

---

## ⚡ Quick Start

For detailed step-by-step instructions from scratch, see [**STEPS.md**](./STEPS.md).

### 1. Database Setup
```powershell
# Create database in PostgreSQL
psql -U postgres -c "CREATE DATABASE saferide;"
```

### 2. Backend Server
```powershell
cd server
Copy-Item .env.example .env    # Configure DATABASE_URL
npm install
npm run migrate                # Run database migrations
npm start                      # Server runs on http://localhost:4000
```

### 3. Frontend Cockpit Dashboard
```powershell
cd client
Copy-Item .env.example .env    # VITE_API_URL=http://localhost:4000
npm install
npm run dev                    # Dashboard runs on http://localhost:5173
```

---

## 🎮 Testing Without Hardware (Simulator)

Test the complete end-to-end system without any physical hardware using the interactive simulator:

```powershell
cd server
npm run simulate
```

### Interactive Keyboard Controls:
| Key | Action Triggered | System Response |
| :---: | :--- | :--- |
| **`f`** | **Simulate Fall / Crash** | Triggers `FALL_DETECTED` (>30 m/s²), red dashboard siren banner, rear LED ON |
| **`a`** | **Simulate Alcohol Vapor** | Triggers `ALCOHOL_BLOCK`, turns alcohol gauge red, cuts off ignition relay |
| **`r`** | **Toggle Helmet Worn** | Simulates head touch sensor; wearing starts an active ride session |
| **`s`** | **Toggle Chin Strap** | Fastens / unbuckles strap buckle microswitch |
| **`q`** | **Quit** | Exits the simulator and logs device offline event |

---

## 🔌 Hardware Assembly & Pinout

> [!WARNING]
> **ESP32 ADC2 Limitation:** MQ-3 Analog Out **must** be connected to **ADC1 (`GPIO 34`)**. On the ESP32, ADC2 pins (`GPIO 14`, etc.) cannot be read while Wi-Fi is enabled. Always use a voltage divider (10kΩ/20kΩ) so MQ-3 output does not exceed 3.3V.

| Component | Pin | ESP32 Pin | Function |
| :--- | :--- | :--- | :--- |
| **MPU6050** | SDA | `GPIO 21` | I2C Data (Acceleration & Gyro) |
| **MPU6050** | SCL | `GPIO 22` | I2C Clock |
| **MQ-3 Gas Sensor** | AO | `GPIO 34` | Alcohol vapor detection (ADC1) |
| **Helmet Touch Sensor** | Signal | `GPIO 25` | Active LOW with pull-up |
| **Chin Strap Switch** | Signal | `GPIO 26` | Active LOW with pull-up |
| **Relay Module** | IN | `GPIO 27` | High = Ignition ON, Low = Cut-off |
| **Rear Warning LED** | Anode (+) | `GPIO 33` | Flashes during crash / alert |
| **SIM800A GSM** | TXD / RXD | `GPIO 16 / 17` | HardwareSerial2 for SMS fallback |

---

## 📡 REST API Reference

Base URL: `http://localhost:4000/api`

| Method | Endpoint | Description |
| :---: | :--- | :--- |
| `GET` | `/health` | Server status and database health check |
| `GET` | `/device/status` | Current live telemetry, active alert, and session ID |
| `POST` | `/device/commands` | Dispatch command to helmet (`{"command": "RESET_ALERT"}`) |
| `GET` | `/telemetry` | Bucketed historical telemetry (`raw`, `10s`, `1m`, `5m`, `1h`) |
| `GET` | `/events` | Filterable, paginated safety and hardware event log |
| `POST` | `/events/:id/acknowledge` | Acknowledge emergency event and silence alarm |
| `GET` | `/sessions` | Paginated list of ride trips with duration and max impact |
| `GET` | `/sessions/:id` | Detailed trip profile with telemetry and trip events |
| `GET` | `/config` | Read current sensing thresholds |
| `PUT` | `/config` | Update thresholds and push live to helmet over WebSocket |
| `GET` | `/stats/summary` | Overall ride safety stats for `24h`, `7d`, or `30d` |

---

## 🌐 Connecting Across Different Networks (Hotspot / Internet)

To run the helmet on the road using a smartphone hotspot:

1. Expose port `4000` via **Cloudflare Tunnel** or **ngrok**:
   ```bash
   ngrok http 4000
   ```
2. In [`firmware/saferide_helmet/saferide_helmet.ino`](file:///c:/Users/Rajendra/Desktop/Projects/smarthelmet/firmware/saferide_helmet/saferide_helmet.ino):
   - Set `WIFI_SSID` and `WIFI_PASS` to your mobile hotspot.
   - Set `WS_HOST` to your ngrok address (`xxxx.ngrok-free.app`) and `WS_PORT = 443`.
   - Switch connection to SSL in `networkSetup()`:
     ```cpp
     ws.beginSSL(WS_HOST, 443, WS_PATH);
     ```
3. Update `client/.env` to point `VITE_API_URL` to your public URL.

---

## 📁 Repository Structure

```
smarthelmet/
├── README.md                          # Project documentation and architecture
├── STEPS.md                           # Complete zero-to-hero setup guide
├── firmware/
│   └── saferide_helmet/
│       └── saferide_helmet.ino        # ESP32 Arduino firmware sketch
├── server/
│   ├── package.json
│   ├── .env.example
│   ├── scripts/
│   │   ├── migrate.js                 # SQL migration runner
│   │   ├── simulate-device.js         # Interactive CLI hardware simulator
│   │   └── test-checklist.js          # Automated end-to-end test suite
│   └── src/
│       ├── server.js                  # HTTP, WebSocket & Socket.IO server
│       ├── app.js                     # Express setup, security & routes
│       ├── db/                        # Database pool & migrations
│       ├── services/                  # Business logic & state management
│       ├── controllers/               # Thin route controllers
│       └── ws/                        # Gateways & Zod schemas
└── client/
    ├── package.json
    ├── .env.example
    ├── vite.config.js
    └── src/
        ├── App.jsx                    # Router & providers
        ├── index.css                  # Cyber/Automotive IoT styling
        ├── context/                   # Socket.IO & live telemetry state
        ├── pages/                     # Dashboard, History, Rides, Settings
        └── components/                # Cockpit status cards, charts & tables
```

---

## 📄 License
This project is licensed under the [MIT License](LICENSE).
