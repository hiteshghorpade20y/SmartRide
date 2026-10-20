# SAFERide Smart Helmet — Complete Setup & Run Guide (From Scratch)

This step-by-step guide walks you through setting up, configuring, and running the complete **SAFERide Smart Helmet** system from scratch on a clean system—without Docker.

---

## Table of Contents
1. [Prerequisites & Software Downloads](#1-prerequisites--software-downloads)
2. [Verify Installed Tools](#2-verify-installed-tools)
3. [PostgreSQL Database Setup](#3-postgresql-database-setup)
4. [Backend Server Setup](#4-backend-server-setup)
5. [Frontend Dashboard Setup](#5-frontend-dashboard-setup)
6. [Testing Without Hardware (Simulator)](#6-testing-without-hardware-simulator)
7. [Physical Hardware Assembly & Firmware Flashing](#7-physical-hardware-assembly--firmware-flashing)
8. [Connecting Over Different Networks (Hotspot / Internet)](#8-connecting-over-different-networks-hotspot--internet)
9. [Troubleshooting & FAQ](#9-troubleshooting--faq)

---

## 1. Prerequisites & Software Downloads

Before beginning, install the following tools if they are not already installed on your computer:

| Tool | Recommended Version | Download Link | Purpose |
| :--- | :--- | :--- | :--- |
| **Node.js** | v20 LTS (or v18+) | [nodejs.org](https://nodejs.org/) | Runs backend server and React build tools |
| **PostgreSQL** | v14, v15, or v16 | [postgresql.org/download/windows](https://www.postgresql.org/download/windows/) | Stores telemetry, events, and ride sessions |
| **Git** | Latest | [git-scm.com](https://git-scm.com/) | Version control and terminal tools |
| **Arduino IDE** | 2.x | [arduino.cc/en/software](https://www.arduino.cc/en/software) | Flashing firmware to the ESP32 |

> [!IMPORTANT]
> **Windows Installation Tip for PostgreSQL:**
> During the PostgreSQL installer wizard:
> 1. Remember the superuser password you set for the `postgres` user.
> 2. Leave the default port as `5432`.
> 3. Ensure the installation directory (e.g. `C:\Program Files\PostgreSQL\16\bin`) is added to your system `PATH`.

---

## 2. Verify Installed Tools

Open a new PowerShell terminal and verify that each tool is recognized:

### 2.1 Check Node.js and npm
```powershell
node -v
npm -v
```
*Expected Output:*
- Node: `v18.x` or `v20.x` (e.g., `v20.20.0`)
- npm: `9.x` or `10.x` (e.g., `10.8.2`)

*If Node is not recognized:* Add `C:\Program Files\nodejs\` to your System Environment `PATH` or install Node via `nvm-windows`.

### 2.2 Check PostgreSQL (psql CLI)
```powershell
psql --version
```
*Expected Output:* `psql (PostgreSQL) 16.x` (or 14.x/15.x).

*If `psql` is not recognized:* Add `C:\Program Files\PostgreSQL\16\bin` to your Environment `PATH`, or invoke it directly via `& 'C:\Program Files\PostgreSQL\16\bin\psql.exe'`.

---

## 3. PostgreSQL Database Setup

### 3.1 Verify PostgreSQL Service is Running
Make sure the Windows PostgreSQL service is started:
```powershell
Get-Service *postgres*
```
If the status is `Stopped`, start it with:
```powershell
Start-Service postgresql*
```

### 3.2 Create the `saferide` Database
Connect to PostgreSQL and create the `saferide` database:
```powershell
psql -U postgres -c "CREATE DATABASE saferide;"
```
*(Enter your `postgres` superuser password if prompted).*

### 3.3 Verify Database Connection
```powershell
psql -U postgres -d saferide -c "SELECT current_database(), current_user;"
```
*Expected Output:*
```text
 current_database | current_user 
------------------+--------------
 saferide         | postgres
```

---

## 4. Backend Server Setup

### 4.1 Navigate to the Server Directory
```powershell
cd server
```

### 4.2 Configure Environment File (`.env`)
Create or verify `server/.env`. If starting from scratch:
```powershell
Copy-Item .env.example .env
```
Ensure your `server/.env` contains the following:
```env
PORT=4000
DATABASE_URL=postgres://postgres@localhost:5432/saferide
DEVICE_KEY=saferide-secret-key-12345
CLIENT_ORIGIN=http://localhost:5173
TELEMETRY_STORE_INTERVAL_MS=5000
DEVICE_OFFLINE_TIMEOUT_MS=30000
DEFAULT_DEVICE_ID=SAFERIDE-01
```
*(Note: If your local `postgres` user has a password, format `DATABASE_URL` as `postgres://postgres:YOUR_PASSWORD@localhost:5432/saferide`).*

### 4.3 Install Backend Dependencies
```powershell
npm install
```

### 4.4 Run Database Migrations
Create the tables (`devices`, `device_config`, `ride_sessions`, `telemetry`, `events`) and default seeds:
```powershell
npm run migrate
```
*Expected Output:*
```text
Connected to PostgreSQL for migrations.
Applying migration: 001_init.sql...
Applied migration: 001_init.sql successfully.
All migrations applied successfully.
```

### 4.5 Start the Backend Server
```powershell
npm start
```
*Expected Output:*
```text
[INFO] SAFERide server running on port 4000
[INFO] REST API base: http://localhost:4000/api
[INFO] Device WS endpoint: ws://localhost:4000/device?deviceId=SAFERIDE-01
[INFO] Dashboard Socket.IO enabled for origin: http://localhost:5173
```

Verify in another terminal or browser by visiting `http://localhost:4000/api/health`. It should return:
```json
{ "status": "ok", "db": "up", "uptimeSec": 10 }
```

---

## 5. Frontend Dashboard Setup

Leave the backend running and open a **second terminal window**.

### 5.1 Navigate to the Client Directory
```powershell
cd client
```

### 5.2 Configure Environment File (`.env`)
```powershell
Copy-Item .env.example .env
```
Ensure `client/.env` contains:
```env
VITE_API_URL=http://localhost:4000
```

### 5.3 Install Client Dependencies
```powershell
npm install
```

### 5.4 Start the Frontend Dev Server
```powershell
npm run dev
```
*Expected Output:*
```text
  VITE v5.4.x  ready in 450 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://192.168.x.x:5173/
```

Open **`http://localhost:5173`** in your browser. You will see the SAFERide cockpit with the badge showing:
`Helmet Offline (Waiting for connection)`.

---

## 6. Testing Without Hardware (Simulator)

You can test the complete system before flashing any microcontroller.

Open a **third terminal window**:
```powershell
cd server
npm run simulate
```

### 6.1 Interactive Simulator Keys
The simulator automatically streams 1 Hz telemetry and responds to key presses:
- Press **`f`**: Triggers a **`FALL_DETECTED`** crash alert (`>25 m/s²`). You will immediately see the emergency red alert banner on the web dashboard with sound, and the rear LED turns on.
- Press **`a`**: Triggers **`ALCOHOL_BLOCK`** (spikes MQ-3 ADC value). The ignition interlock relay cuts off on the dashboard.
- Press **`r`**: Toggles helmet worn state (`HELMET_WORN` ↔ `HELMET_REMOVED`). Wearing the helmet starts a new ride session.
- Press **`s`**: Toggles chin strap lock (`STRAP_LOCKED` ↔ `STRAP_OPEN`).
- Press **`q`**: Quits the simulator.

### 6.2 Automated End-to-End Test Suite
Run the automated checklist to test security, telemetry, sessions, and commands:
```powershell
cd server
node scripts/test-checklist.js
```

---

## 7. Physical Hardware Assembly & Firmware Flashing

### 7.1 Required Hardware Components
1. **ESP32 Dev Module** (ESP32-WROOM-32)
2. **MPU6050 6-Axis Accelerometer/Gyroscope**
3. **MQ-3 Alcohol Gas Sensor** (Analog Output)
4. **Resistor Voltage Divider** (e.g. 10kΩ / 20kΩ to step down MQ-3 5V AO to ≤3.3V)
5. **Helmet Touch Sensor / IR Sensor** (Detects head presence)
6. **Chin Strap Microswitch / Buckle Sensor**
7. **Relay Module** (Controls bike ignition)
8. **Rear Ultra-Bright Red LED**
9. **SIM800A GSM Module** (SMS emergency fallback)

### 7.2 Wiring Connections

| Component | Pin on Sensor/Module | ESP32 Pin | Notes |
| :--- | :--- | :--- | :--- |
| **MPU6050** | SDA | `GPIO 21` | Standard I2C Data |
| **MPU6050** | SCL | `GPIO 22` | Standard I2C Clock |
| **MQ-3 Alcohol** | AO | `GPIO 34` | **Must be ADC1** (ADC2 pins fail when WiFi is active). Use voltage divider. |
| **Helmet Sensor** | Signal | `GPIO 25` | Active LOW with internal pull-up |
| **Strap Switch** | Signal | `GPIO 26` | Active LOW with internal pull-up |
| **Ignition Relay**| IN | `GPIO 27` | High = Ignition Enabled, Low = Cut-off |
| **Rear LED** | Anode (+) | `GPIO 33` | Via 220Ω current limiting resistor |
| **SIM800A GSM** | TXD | `GPIO 16` | Connects to ESP32 RX2 |
| **SIM800A GSM** | RXD | `GPIO 17` | Connects to ESP32 TX2 |

### 7.3 Install Arduino IDE Libraries
In Arduino IDE, open **Tools > Manage Libraries...** and install:
1. **`WebSockets`** by Markus Sattler (Links2004)
2. **`ArduinoJson`** (v6 or v7) by Benoît Blanchon
3. **`Adafruit MPU6050`** by Adafruit
4. **`Adafruit Unified Sensor`** by Adafruit

### 7.4 Configure and Upload Firmware
1. Open [`firmware/saferide_helmet/saferide_helmet.ino`](file:///c:/Users/Rajendra/Desktop/Projects/smarthelmet/firmware/saferide_helmet/saferide_helmet.ino).
2. Update lines 37–45:
   ```cpp
   const char *WIFI_SSID    = "YOUR_WIFI_NAME";
   const char *WIFI_PASS    = "YOUR_WIFI_PASSWORD";
   const char *WS_HOST      = "192.168.1.10"; // YOUR PC's local IP address (run 'ipconfig' to find)
   const uint16_t WS_PORT   = 4000;
   const char *DEVICE_KEY   = "saferide-secret-key-12345";
   const char *EMERGENCY_PHONE = "+919876543210"; // Emergency contact number for GSM SMS
   ```
3. Connect the ESP32 via USB.
4. Select **Tools > Board > ESP32 Dev Module**.
5. Select the correct **COM Port**.
6. Click **Upload**.
7. Open Serial Monitor at **115200 baud** to confirm initialization and connection.

---

## 8. Connecting Over Different Networks (Hotspot / Internet)

If your helmet is on the road connected to your mobile phone hotspot and your server is at home or in the cloud:

1. **Expose Port 4000 Publicly (e.g. using ngrok or Cloudflare Tunnel):**
   ```bash
   ngrok http 4000
   ```
   This gives you a public HTTPS address like `https://abcdef.ngrok-free.app`.

2. **Update Firmware to Secure WebSockets (`wss://`):**
   In `saferide_helmet.ino`:
   - Change `WS_HOST` to `"abcdef.ngrok-free.app"`
   - Change `WS_PORT` to `443`
   - In `networkSetup()`, replace `ws.begin(WS_HOST, WS_PORT, WS_PATH);` with:
     ```cpp
     ws.beginSSL(WS_HOST, 443, WS_PATH);
     ```

3. **Update Client `.env`:**
   ```env
   VITE_API_URL=https://abcdef.ngrok-free.app
   ```

---

## 9. Troubleshooting & FAQ

### Q1: `psql` is not recognized as an internal or external command.
- **Fix:** Add `C:\Program Files\PostgreSQL\<version>\bin` to your Windows Environment Variables `Path`. Or run commands with full path: `& 'C:\Program Files\PostgreSQL\16\bin\psql.exe'`.

### Q2: Backend shows `database "saferide" does not exist`.
- **Fix:** Run `psql -U postgres -c "CREATE DATABASE saferide;"` in your terminal.

### Q3: Helmet shows offline on dashboard even after turning on ESP32.
- Check that your PC's firewall allows incoming connections on port `4000`.
- Verify the ESP32 Serial Monitor displays `Connected to SAFERide Gateway`.
- Make sure `WS_HOST` in firmware is your computer's local IP (e.g. `192.168.1.x`), NOT `localhost`.

### Q4: MQ-3 sensor readings become 0 or fluctuate when WiFi turns on.
- **Root Cause:** MQ-3 is connected to an ADC2 pin (e.g. GPIO 14). On ESP32, ADC2 cannot be read while WiFi is active.
- **Fix:** Connect MQ-3 analog output to an **ADC1 pin** (`GPIO 34`, `GPIO 35`, or `GPIO 32`).

### Q5: How to reset a fall alert?
- Click the **"Acknowledge Alert"** button on the red banner to silence the alarm in the dashboard.
- Click **"Reset Helmet Alert"** on the dashboard to send the `RESET_ALERT` frame back to the helmet, which turns off the rear warning LED and clears the ignition interlock.
