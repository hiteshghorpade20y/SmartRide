# Connecting the Helmet to the Website — Baby Steps

This guide takes your **working helmet code** (IR, strap, MQ-3, MPU6050, GPS, GSM SMS) and connects it to the **SmartRide website** in this repo, first on your laptop, then deployed on the internet.

```
 HELMET (ESP32)                     SERVER (Render)                 WEBSITE (Vercel)
 sensors + GPS + SMS   ──WiFi──▶   Node.js /device  ──Socket.IO──▶  React dashboard
 (phone hotspot)        wss://      + Postgres (Neon)                (any browser)
        │
        └── SMS to neighbour (GSM) — still works even with no internet
```

**Files involved**

| File | What it is |
|---|---|
| `firmware/smart_helmet_connected/smart_helmet_connected.ino` | Your helmet code + WiFi/website link (flash this) |
| `server/` | Backend: receives helmet data, stores it, pushes it live to the website |
| `client/` | The website (dashboard) |
| `render.yaml` | One-click deploy config for the backend on Render |
| `client/vercel.json` | Makes page refreshes work on Vercel |

The old `firmware/saferide_helmet/` sketch was written for different hardware (relay, touch sensor, no GPS). Use the new `smart_helmet_connected` sketch instead.

---

## Part 1 — Two hardware fixes (do these first)

### Step 1.1 — Move MQ-3 from GPIO14 to GPIO34

GPIO14 is an **ADC2** pin. On the ESP32, ADC2 pins **cannot be read while WiFi is on**, so the alcohol reading breaks once the helmet connects to the internet.

1. Unplug the MQ-3 **AO** wire from GPIO14.
2. Connect it to **GPIO34** through a voltage divider: AO → 10 kΩ → GPIO34 → 20 kΩ → GND.
   (The MQ-3 module can output up to 5 V; the ESP32 pin must never see more than 3.3 V.)
3. The new sketch already uses `MQ3_PIN 34`.
4. After the move, re-check your alcohol threshold (1800). Readings may shift a bit because of the divider. You can change the threshold later from the website.

### Step 1.2 — Fix the neighbour's phone number

`+91935299332` has only **9 digits** after `+91`. Indian mobile numbers have 10, so the SMS will fail. Put the full number in `PHONE_NUMBER`.

---

## Part 2 — Run the website on your laptop

**Install once:** [Node.js 20+](https://nodejs.org), [PostgreSQL 16](https://www.postgresql.org/download/), [Git](https://git-scm.com).

### Step 2.1 — Get the code

```bash
git clone https://github.com/Mayurkhalse/SmartRide.git
cd SmartRide
```

### Step 2.2 — Create the database

```bash
psql -U postgres -c "CREATE DATABASE saferide;"
```

### Step 2.3 — Start the backend

```bash
cd server
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
```

Open `server/.env` and set:

```
DATABASE_URL=postgres://postgres:YOUR_PG_PASSWORD@localhost:5432/saferide
DEVICE_KEY=pick-any-long-secret-text
CLIENT_ORIGIN=http://localhost:5173
```

Then:

```bash
npm install
npm run migrate               # creates the tables
npm start                     # should print: SAFERide server running on port 4000
```

Check it: open http://localhost:4000/api/health in a browser. You should see `"db":"up"`.

### Step 2.4 — Start the website

New terminal:

```bash
cd client
cp .env.example .env          # contains VITE_API_URL=http://localhost:4000
npm install
npm run dev
```

Open http://localhost:5173. The badge in the top-right will say **OFFLINE**, because no helmet is connected yet.

### Step 2.5 — Test without the helmet (optional but recommended)

New terminal:

```bash
cd server
npm run simulate
```

The badge turns **ONLINE**. Press `f` for a fake crash, `a` for alcohol, `r` / `s` to toggle helmet and strap, `q` to quit. If the dashboard reacts, the website side works.

---

## Part 3 — Connect the real helmet (still on your laptop)

### Step 3.1 — Install two new Arduino libraries

Arduino IDE → **Tools → Manage Libraries**:
- **WebSockets** by *Markus Sattler*
- **ArduinoJson** by *Benoit Blanchon* (version 7.x)

(TinyGPSPlus, Adafruit MPU6050 and Adafruit Unified Sensor are already installed.)

### Step 3.2 — Find your laptop's IP address

- Windows: `ipconfig` → "IPv4 Address" (e.g. `192.168.1.10`)
- Mac: `ipconfig getifaddr en0`

The helmet and laptop **must be on the same WiFi** (a phone hotspot works for both).

### Step 3.3 — Fill in the settings at the top of the sketch

Open `firmware/smart_helmet_connected/smart_helmet_connected.ino`:

```cpp
const char* WIFI_SSID = "YourHotspotName";
const char* WIFI_PASS = "YourHotspotPassword";

const char*    WS_HOST = "192.168.1.10";   // your laptop IP
const uint16_t WS_PORT = 4000;
const bool     USE_SSL = false;

const char* DEVICE_KEY = "pick-any-long-secret-text";   // SAME as server/.env
```

ESP32 only joins **2.4 GHz** WiFi. If your phone hotspot is set to 5 GHz, change it to 2.4 GHz (or "maximise compatibility" on iPhone).

### Step 3.4 — Upload and watch the Serial Monitor (115200 baud)

You should see, in order:

```
MPU6050 CONNECTED
NEO-6M GPS INITIALIZED
ESP32 SMART HELMET STARTED
WIFI CONNECTED, IP: 192.168.x.x
WS: CONNECTED TO WEBSITE SERVER
WS: CONFIG RECEIVED - alcohol limit 1800, impact limit 25.00
```

and the status block now shows `WIFI : CONNECTED` and `WEBSITE LINK : ONLINE`.

On the website the badge turns **ONLINE**. Wear the helmet, buckle the strap, and the cards update every second. Once the GPS gets a fix (outdoors, 1–5 minutes), the **GPS Location** card shows the coordinates and a map.

### Step 3.5 — Try each feature

| Do this | Website should show |
|---|---|
| Wear / remove helmet | Helmet card changes, "Helmet worn/removed" in the event log, a ride starts/ends under **Rides** |
| Buckle / unbuckle strap | Strap card changes |
| Bring alcohol (sanitiser) near MQ-3 | Alcohol bar goes red, `ALCOHOL_BLOCK` event, then an `SMS_RESULT` event |
| Shake/drop test while worn + strapped | Red **FALL / IMPACT** banner with siren, **Open Crash Location** button, then `SMS_RESULT` |
| Click **Reset Helmet Alert** | Helmet LED stops blinking (accident mode cleared) |
| Change thresholds on **Thresholds** page | Serial Monitor prints `WS: CONFIG RECEIVED ...` |

---

## Part 4 — Deploy to the internet (free)

Plan: **Neon** (database) → **Render** (backend) → **Vercel** (website) → point the helmet at Render.

### Step 4.1 — Push the code to your GitHub

Render and Vercel deploy straight from GitHub. Make sure this branch with the new files is pushed to `Mayurkhalse/SmartRide` (or your own fork).

### Step 4.2 — Create the database on Neon

1. Sign up at https://neon.com (free, no card).
2. **New Project** → name `smartride` → region **Asia Pacific (Singapore)** → Create.
3. Click **Connect**, copy the connection string. It looks like:
   `postgresql://user:password@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
4. Keep it; you'll paste it into Render.

> Why Neon and not Render's database? Render's free Postgres is deleted 30 days after you create it. Neon's free plan doesn't expire.

### Step 4.3 — Make a strong device key

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Copy the output. This exact text goes into Render **and** into the firmware.

### Step 4.4 — Deploy the backend on Render

1. Sign up at https://render.com with GitHub.
2. **New → Blueprint** → pick the SmartRide repo. Render reads `render.yaml`.
3. It asks for three values:
   - `DATABASE_URL` → the Neon string from 4.2
   - `DEVICE_KEY` → the key from 4.3
   - `CLIENT_ORIGIN` → type `http://localhost:5173` for now (you'll add the Vercel URL in 4.6)
4. Click **Apply**. Wait for the deploy to finish (logs end with `SAFERide server running`).
5. Copy your service URL, e.g. `https://smartride-server.onrender.com`.
6. Check `https://smartride-server.onrender.com/api/health` → `"db":"up"`.

(If you prefer clicking instead of the Blueprint: **New → Web Service**, Root Directory `server`, Build `npm ci`, Start `npm run migrate && npm start`, then add the same environment variables plus `NODE_ENV=production`.)

### Step 4.5 — Deploy the website on Vercel

1. Sign up at https://vercel.com with GitHub.
2. **Add New → Project** → import SmartRide.
3. **Root Directory**: `client`. Framework preset: **Vite** (auto-detected).
4. **Environment Variables**: `VITE_API_URL` = `https://smartride-server.onrender.com` (your Render URL, no trailing slash).
5. **Deploy**. Copy the site URL, e.g. `https://smartride.vercel.app`.

### Step 4.6 — Allow the website to talk to the backend

Render → your service → **Environment** → edit `CLIENT_ORIGIN`:

```
https://smartride.vercel.app,http://localhost:5173
```

Save; Render redeploys. Open the Vercel site — you should see the dashboard (badge OFFLINE until the helmet connects).

### Step 4.7 — Point the helmet at Render

In the sketch:

```cpp
const char*    WS_HOST = "smartride-server.onrender.com";  // no https://, no slash
const uint16_t WS_PORT = 443;
const bool     USE_SSL = true;

const char* DEVICE_KEY = "the-key-from-step-4.3";
```

Set `WIFI_SSID` / `WIFI_PASS` to the phone hotspot you'll ride with. Upload. Serial Monitor should show `WS: CONNECTED TO WEBSITE SERVER`, and the Vercel site goes **ONLINE**.

Now anyone with the website link can watch the helmet live from anywhere, while the SMS keeps working on its own through the GSM module.

---

## Part 5 — Things to know about the free plan

- **Render free spins the server down after 15 minutes with no traffic.** While the helmet is on and connected it sends data every second, which keeps the server awake. After a long idle period, the first visit (or the helmet reconnecting) wakes it up in about a minute; the helmet retries automatically every 3 seconds.
- **Upgrade later if needed:** Render's paid instance removes the sleep entirely.
- **The SMS never depends on the website.** If WiFi, Render or Neon is down, the helmet still detects accidents, blinks the LED and sends the SMS.

---

## Part 6 — Troubleshooting

| Problem | Fix |
|---|---|
| Serial says `WIFI DISCONNECTED` forever | Wrong SSID/password, or hotspot is 5 GHz only |
| WiFi connects but never `WS: CONNECTED` (local) | Wrong laptop IP; laptop firewall blocking port 4000 (allow Node.js on private networks); server not running |
| WiFi connects but never `WS: CONNECTED` (Render) | `WS_HOST` must be just the hostname; `WS_PORT 443`; `USE_SSL true`; Render service asleep (open the health URL once) |
| Render logs say `Unauthorized device connection attempt rejected (401)` | `DEVICE_KEY` in firmware ≠ Render's `DEVICE_KEY` |
| Website loads but stays OFFLINE / no data | `VITE_API_URL` wrong in Vercel (redeploy after changing it); `CLIENT_ORIGIN` on Render missing your Vercel URL |
| Refreshing a page on Vercel gives 404 | `client/vercel.json` must be in the repo |
| Render deploy fails at `migrate` | Check `DATABASE_URL`. If the Neon string ends with `&channel_binding=require`, remove that part |
| Alcohol reads 0 or jumps around | MQ-3 still on GPIO14 — move it to GPIO34 (Part 1) |
| GPS card says "Waiting for GPS Fix" | Go outdoors with a clear sky view; first fix can take several minutes |
| SMS fails | Check the phone number has 10 digits after +91, SIM has balance, GSM module has enough current (SIM800 needs ~2 A peaks) |

---

## Part 7 — Before showing it publicly

The website has **no login**: anyone with the URL can see live data, change thresholds and reset alerts. For a college demo that's fine. Before sharing the link widely, add a login (or at least protect `PUT /api/config` and `POST /api/device/commands`).

---

## What changed in this branch

- **New firmware** `firmware/smart_helmet_connected/` — your code + WiFi/WebSocket link running on its own core, MQ-3 on GPIO34, GPS in telemetry, location attached to accident events, thresholds and reset from the website.
- **Server** — accepts optional GPS fields (`gpsFix`, `lat`, `lng`, `satellites`, `speedKmph`); stores crash location in the `FALL_DETECTED` event; `CLIENT_ORIGIN` accepts several comma-separated URLs; Node ≥ 20 declared.
- **Website** — new **GPS Location** card with live map; the crash banner gets an **Open Crash Location** button.
- **Deploy config** — `render.yaml` (backend) and `client/vercel.json` (website).
