/*
 * SmartRide / SAFERide - Smart Helmet firmware (ESP32) - WEBSITE CONNECTED
 *
 * This is your existing helmet code (IR, strap, MQ-3, MPU6050, GPS, GSM SMS)
 * with a live link to the SmartRide website added on top.
 *
 * What was added:
 *   1. WiFi + WebSocket connection to the SmartRide server (/device endpoint)
 *   2. Telemetry sent once per second (helmet, strap, alcohol, accel, GPS)
 *   3. Events sent when something changes (helmet on/off, strap, alcohol,
 *      accident, SMS result)
 *   4. Thresholds can be changed from the website Settings page
 *   5. "Reset alert" button on the website clears accident mode on the helmet
 *   6. GSM module status (responding, network registered, signal strength)
 *      checked every few seconds without blocking, shown live on the website
 *
 * Safety design: all networking runs in its own task on core 0. Your sensor
 * and SMS logic keeps running on core 1 exactly as before, so a slow or
 * missing WiFi/server can never delay accident detection or the SMS.
 *
 * IMPORTANT WIRING CHANGE: MQ-3 moved from GPIO14 to GPIO34.
 * GPIO14 is an ADC2 pin, and ADC2 cannot be read while WiFi is on.
 *
 * Libraries (Arduino IDE > Library Manager):
 *   - Adafruit MPU6050, Adafruit Unified Sensor   (already used)
 *   - TinyGPSPlus                                  (already used)
 *   - WebSockets  by Markus Sattler               (NEW)
 *   - ArduinoJson by Benoit Blanchon, v7.x        (NEW)
 */

#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <TinyGPSPlus.h>
#include <math.h>

#include <WiFi.h>
#include <WebSocketsClient.h>
#include <ArduinoJson.h>

// ============== WEBSITE / NETWORK SETTINGS ======
// Fill these in. See INTEGRATION_GUIDE.md.

const char* WIFI_SSID = "YOUR_WIFI_OR_HOTSPOT";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";

// STEP A - local testing (laptop on the same WiFi):
//   WS_HOST = your laptop's IP (e.g. "192.168.1.10"), WS_PORT = 4000, USE_SSL = false
// STEP B - after deploying to Render:
//   WS_HOST = "your-service.onrender.com" (no https://), WS_PORT = 443, USE_SSL = true
const char*    WS_HOST = "192.168.1.10";
const uint16_t WS_PORT = 4000;
const bool     USE_SSL = false;

const char* DEVICE_ID  = "SAFERIDE-01";
// Must be exactly the same as DEVICE_KEY in the server's environment variables
const char* DEVICE_KEY = "change-me-to-a-long-random-string";

const unsigned long TELEMETRY_INTERVAL = 1000;

// ============== PIN CONFIGURATION ==============

#define IR_PIN       4
#define STRAP_PIN    15
#define MQ3_PIN      34      // was 14 (ADC2) - moved to ADC1 so it works with WiFi on
#define LED_PIN      5

#define MPU_SDA      21
#define MPU_SCL      22

#define GSM_RX       18
#define GSM_TX       19

#define GPS_RX       16
#define GPS_TX       17

// ============== HARDWARE ========================

HardwareSerial gsm(2);
HardwareSerial gpsSerial(1);

Adafruit_MPU6050 mpu;
TinyGPSPlus gps;

WebSocketsClient ws;

// ============== NEIGHBOUR PHONE =================

// Enter neighbour's mobile number with country code (+91 followed by 10 digits)
const char PHONE_NUMBER[] = "+91935299332";

// ============== SENSOR SETTINGS =================

// These two can now be changed from the website (Settings page),
// so they are variables instead of const.
volatile int   alcoholThreshold = 1800;
volatile float impactThreshold  = 25.0;

const int IR_WORN_LEVEL = LOW;
const int STRAP_FASTENED_LEVEL = LOW;

// Suppress alert if accumulated angular travel
// reaches this value during confirmation
const float MULTIPLE_ROTATION_LIMIT = 720.0;

// ============== TIMERS ==========================

const unsigned long SENSOR_INTERVAL = 250;
const unsigned long MPU_INTERVAL = 50;
const unsigned long DISPLAY_INTERVAL = 500;

const unsigned long IMPACT_CONFIRM_WINDOW = 1500;
const unsigned long ACCIDENT_LOCKOUT = 30000;
const unsigned long ALCOHOL_ALERT_INTERVAL = 60000;

const unsigned long GSM_POLL_INTERVAL = 5000;    // ask GSM for status every 5 s
const unsigned long GSM_REPLY_TIMEOUT = 25000;   // no reply this long = GSM not responding

const unsigned long GPS_WAIT_TIME = 5000;
const unsigned long GPS_MAX_AGE = 10000;

// ============== SYSTEM VARIABLES ================

bool mpuReady = false;

bool helmetWorn = false;
bool strapFastened = false;
bool alcoholDetected = false;
bool readyToGo = false;

bool accidentMode = false;
bool impactCandidate = false;
bool multipleRotationDetected = false;

bool ledState = false;
bool ledWarningActive = false;

int alcoholValue = 0;

float acceleration = 0;
float accelPeak = 0;          // highest acceleration since the last telemetry frame
float rotationSpeed = 0;
float rotationTravelDeg = 0;

unsigned long lastSensorRead = 0;
unsigned long lastMPURead = 0;
unsigned long lastDisplay = 0;
unsigned long lastLedToggle = 0;
unsigned long lastTelemetrySent = 0;

unsigned long impactStartTime = 0;
unsigned long lastRotationUpdate = 0;

unsigned long lastAccidentAlert = 0;
unsigned long lastAlcoholAlert = 0;

// GSM module status (shown on the website)
bool gsmResponding = false;
bool gsmRegistered = false;
int  gsmSignal = -1;             // AT+CSQ value: 0-31, 99 = unknown
unsigned long lastGsmReply = 0;
unsigned long lastGsmPoll = 0;
bool gsmAskCreg = true;
String gsmLine = "";

// previous states, so events are sent only when something changes
bool sensorsInitialised = false;
bool prevHelmetWorn = false;
bool prevStrapFastened = false;
bool prevAlcoholDetected = false;

// ============== NETWORK TASK (core 0) ===========
// The main loop never talks to the socket directly. It drops JSON messages
// into a queue, and this task sends them. Commands from the website set
// flags that the main loop picks up.

struct OutMsg {
  char json[384];
};

QueueHandle_t outQueue = NULL;

volatile bool wsConnected = false;
volatile bool resetRequested = false;
volatile bool helloPending = false;

String wsPath;
String wsAuthHeader;

// prototypes (written by hand so the default argument is declared once)
void queueMessage(JsonDocument& doc);
void sendEvent(const char* eventName, const String& message, float accel,
               bool withLocation = false);
void sendTelemetry();
void parseGsmText(const String& text);

void queueMessage(JsonDocument& doc) {

  if (!wsConnected || outQueue == NULL) {
    return;   // website not connected - helmet keeps working on its own
  }

  OutMsg m;
  size_t n = serializeJson(doc, m.json, sizeof(m.json));

  if (n == 0 || n >= sizeof(m.json) - 1) {
    Serial.println("WS: message too large, dropped");
    return;
  }

  // never block the safety loop - drop the message if the queue is full
  xQueueSend(outQueue, &m, 0);
}

void sendEvent(const char* eventName, const String& message, float accel,
               bool withLocation) {

  JsonDocument doc;

  doc["type"] = "event";
  doc["event"] = eventName;
  doc["message"] = message.substring(0, 199);   // server limit is 200 chars
  doc["accel"] = accel;

  if (withLocation &&
      gps.location.isValid() &&
      gps.location.age() < GPS_MAX_AGE) {

    doc["lat"] = gps.location.lat();
    doc["lng"] = gps.location.lng();
  }

  queueMessage(doc);
}

void sendTelemetry() {

  JsonDocument doc;

  doc["type"] = "telemetry";
  doc["uptimeMs"] = millis();
  doc["helmetWorn"] = helmetWorn;
  doc["strapLocked"] = strapFastened;
  doc["alcoholAdc"] = constrain(alcoholValue, 0, 4095);
  doc["alcoholDetected"] = alcoholDetected;
  doc["accel"] = acceleration;
  doc["accelPeak"] = max(accelPeak, acceleration);
  doc["mpuOk"] = mpuReady;
  doc["monitoring"] = mpuReady && helmetWorn && strapFastened;

  // No ignition relay on this helmet: "relayEnabled" is shown on the website
  // as the overall READY TO GO / SAFETY ALERT status.
  doc["relayEnabled"] = readyToGo;
  doc["rearLed"] = ledWarningActive;

  bool gpsFix = gps.location.isValid() &&
                gps.location.age() < GPS_MAX_AGE;

  doc["gpsFix"] = gpsFix;

  if (gpsFix) {
    doc["lat"] = gps.location.lat();
    doc["lng"] = gps.location.lng();
  }

  if (gps.satellites.isValid()) {
    doc["satellites"] = (int)gps.satellites.value();
  }

  if (gps.speed.isValid()) {
    doc["speedKmph"] = gps.speed.kmph();
  }

  doc["gsmOk"] = gsmResponding;
  doc["gsmRegistered"] = gsmRegistered;

  if (gsmSignal >= 0 && gsmSignal <= 31) {
    doc["gsmSignal"] = gsmSignal;
  }

  queueMessage(doc);

  accelPeak = 0;
}

void onWsEvent(WStype_t type, uint8_t* payload, size_t length) {

  switch (type) {

    case WStype_CONNECTED:
      wsConnected = true;
      helloPending = true;          // main loop sends hello + current state
      Serial.println("WS: CONNECTED TO WEBSITE SERVER");
      break;

    case WStype_DISCONNECTED:
      if (wsConnected) {
        Serial.println("WS: DISCONNECTED (will retry)");
      }
      wsConnected = false;
      break;

    case WStype_TEXT: {
      JsonDocument doc;

      if (deserializeJson(doc, payload, length)) {
        return;
      }

      const char* msgType = doc["type"] | "";

      if (strcmp(msgType, "config") == 0) {

        alcoholThreshold = doc["alcoholLimit"] | (int)alcoholThreshold;
        impactThreshold  = doc["impactLimit"]  | (float)impactThreshold;

        Serial.print("WS: CONFIG RECEIVED - alcohol limit ");
        Serial.print(alcoholThreshold);
        Serial.print(", impact limit ");
        Serial.println(impactThreshold);

      } else if (strcmp(msgType, "command") == 0 &&
                 strcmp(doc["command"] | "", "RESET_ALERT") == 0) {

        resetRequested = true;
        Serial.println("WS: RESET_ALERT RECEIVED");
      }
      break;
    }

    default:
      break;
  }
}

void networkTask(void* parameter) {

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  wsPath = String("/device?deviceId=") + DEVICE_ID;
  wsAuthHeader = String("x-device-key: ") + DEVICE_KEY;

  ws.setExtraHeaders(wsAuthHeader.c_str());
  ws.onEvent(onWsEvent);
  ws.setReconnectInterval(3000);
  ws.enableHeartbeat(15000, 3000, 2);

  if (USE_SSL) {
    ws.beginSSL(WS_HOST, WS_PORT, wsPath.c_str());
  } else {
    ws.begin(WS_HOST, WS_PORT, wsPath.c_str());
  }

  bool wifiWasConnected = false;
  OutMsg m;

  for (;;) {

    bool wifiConnected = (WiFi.status() == WL_CONNECTED);

    if (wifiConnected != wifiWasConnected) {
      wifiWasConnected = wifiConnected;

      if (wifiConnected) {
        Serial.print("WIFI CONNECTED, IP: ");
        Serial.println(WiFi.localIP());
      } else {
        Serial.println("WIFI DISCONNECTED (will retry)");
        wsConnected = false;
      }
    }

    if (wifiConnected) {

      ws.loop();

      while (ws.isConnected() &&
             xQueueReceive(outQueue, &m, 0) == pdTRUE) {

        ws.sendTXT(m.json);
      }
    }

    vTaskDelay(pdMS_TO_TICKS(5));
  }
}

// ============== GPS FUNCTIONS ===================

void updateGPS() {

  while (gpsSerial.available()) {
    gps.encode(gpsSerial.read());
  }
}

String getGPSLocation() {

  Serial.println("Getting GPS location...");

  unsigned long start = millis();

  while (millis() - start < GPS_WAIT_TIME) {

    updateGPS();

    if (gps.location.isValid() &&
        gps.location.age() < GPS_MAX_AGE) {

      break;
    }

    delay(10);
  }

  if (gps.location.isValid() &&
      gps.location.age() < GPS_MAX_AGE) {

    double latitude = gps.location.lat();
    double longitude = gps.location.lng();

    Serial.println("GPS LOCATION AVAILABLE");

    Serial.print("LATITUDE: ");
    Serial.println(latitude, 6);

    Serial.print("LONGITUDE: ");
    Serial.println(longitude, 6);

    String mapsLink =
      "https://maps.google.com/?q=" +
      String(latitude, 6) + "," +
      String(longitude, 6);

    return mapsLink;
  }

  Serial.println("GPS FIX NOT AVAILABLE");

  return "GPS LOCATION UNAVAILABLE";
}

// ============== GSM FUNCTIONS ===================

String readGSM(unsigned long waitMs) {

  String response = "";

  unsigned long start = millis();

  while (millis() - start < waitMs) {

    updateGPS();

    while (gsm.available()) {

      response += (char)gsm.read();
    }

    delay(1);
  }

  if (response.length() > 0) {

    Serial.print("GSM RESPONSE: ");
    Serial.println(response);

    parseGsmText(response);
  }

  return response;
}

// Reads "+CREG: 0,1" (network) and "+CSQ: 18,0" (signal) from GSM replies
void parseGsmText(const String& text) {

  if (text.length() == 0) {
    return;
  }

  gsmResponding = true;
  lastGsmReply = millis();

  int i = text.indexOf("+CREG:");

  if (i >= 0) {
    int comma = text.indexOf(",", i);

    if (comma >= 0) {
      int stat = text.substring(comma + 1).toInt();
      gsmRegistered = (stat == 1 || stat == 5);   // 1 = home, 5 = roaming
    }
  }

  i = text.indexOf("+CSQ:");

  if (i >= 0) {
    gsmSignal = text.substring(i + 5).toInt();
  }
}

// Non-blocking GSM health check - called every loop
void pollGSM() {

  // read whatever the GSM module has sent, line by line
  while (gsm.available()) {

    char c = (char)gsm.read();

    if (c == '\n') {
      gsmLine.trim();
      parseGsmText(gsmLine);
      gsmLine = "";
    } else if (c != '\r' && gsmLine.length() < 80) {
      gsmLine += c;
    }
  }

  // ask for network status and signal, one at a time
  if (millis() - lastGsmPoll >= GSM_POLL_INTERVAL) {

    lastGsmPoll = millis();

    gsm.println(gsmAskCreg ? "AT+CREG?" : "AT+CSQ");

    gsmAskCreg = !gsmAskCreg;
  }

  // no reply for a long time = module unplugged / no power
  if (millis() - lastGsmReply > GSM_REPLY_TIMEOUT) {
    gsmResponding = false;
    gsmRegistered = false;
    gsmSignal = -1;
  }
}

bool sendSMS(String message) {

  Serial.println();
  Serial.println("SENDING SMS TO NEIGHBOUR...");

  gsm.println("AT+CMGF=1");

  String response = readGSM(1000);

  if (response.indexOf("OK") == -1) {

    Serial.println("GSM TEXT MODE ERROR");

    return false;
  }

  gsm.print("AT+CMGS=\"");
  gsm.print(PHONE_NUMBER);
  gsm.println("\"");

  response = readGSM(3000);

  if (response.indexOf(">") == -1) {

    Serial.println("SMS PROMPT ERROR");

    return false;
  }

  gsm.print(message);
  gsm.write(26);

  response = readGSM(15000);

  if (response.indexOf("+CMGS:") >= 0 &&
      response.indexOf("OK") >= 0) {

    Serial.println("SMS SUBMITTED SUCCESSFULLY");

    return true;
  }

  Serial.println("SMS SUBMISSION NOT CONFIRMED");

  return false;
}

// ============== LED FUNCTIONS ===================

void blinkLED() {

  if (millis() - lastLedToggle >= 250) {

    lastLedToggle = millis();

    ledState = !ledState;

    digitalWrite(LED_PIN, ledState);
  }
}

// ============== SENSOR READING ==================

void readSensors() {

  // Helmet detection
  helmetWorn =
    (digitalRead(IR_PIN) == IR_WORN_LEVEL);

  // Strap detection
  strapFastened =
    (digitalRead(STRAP_PIN) == STRAP_FASTENED_LEVEL);

  // MQ3 alcohol detection
  alcoholValue = analogRead(MQ3_PIN);

  alcoholDetected =
    (alcoholValue >= alcoholThreshold);

  // Overall status
  readyToGo =
    helmetWorn &&
    strapFastened &&
    !alcoholDetected;
}

// Send an event to the website whenever helmet / strap / alcohol changes
void reportStateChanges() {

  if (!sensorsInitialised) {
    prevHelmetWorn = helmetWorn;
    prevStrapFastened = strapFastened;
    prevAlcoholDetected = alcoholDetected;
    sensorsInitialised = true;
    return;
  }

  if (helmetWorn != prevHelmetWorn) {
    sendEvent(helmetWorn ? "HELMET_WORN" : "HELMET_REMOVED",
              helmetWorn ? "Helmet worn" : "Helmet removed", 0);
    prevHelmetWorn = helmetWorn;
  }

  if (strapFastened != prevStrapFastened) {
    sendEvent(strapFastened ? "STRAP_LOCKED" : "STRAP_OPEN",
              strapFastened ? "Strap fastened" : "Strap opened", 0);
    prevStrapFastened = strapFastened;
  }

  if (alcoholDetected && !prevAlcoholDetected) {
    sendEvent("ALCOHOL_BLOCK",
              "MQ3 threshold exceeded. Reading: " + String(alcoholValue), 0);
  }
  prevAlcoholDetected = alcoholDetected;
}

// Runs when the helmet (re)connects to the server
void sendHello() {

  sendEvent("DEVICE_HELLO", "Helmet connected", 0);

  if (!mpuReady) {
    sendEvent("SENSOR_FAULT", "MPU6050 not detected", 0);
  }

  // let the website know the current state straight away
  sendTelemetry();
}

// Website pressed "Reset alert"
void handleResetCommand() {

  accidentMode = false;
  impactCandidate = false;
  multipleRotationDetected = false;
  rotationTravelDeg = 0;

  Serial.println("ALERT RESET FROM WEBSITE");
}

// ============== ACCIDENT SMS ====================

void handleAccident() {

  unsigned long now = millis();

  if (lastAccidentAlert != 0 &&
      now - lastAccidentAlert < ACCIDENT_LOCKOUT) {

    Serial.println("ACCIDENT ALERT LOCKOUT ACTIVE");

    return;
  }

  // Verify helmet and strap again
  if (!helmetWorn || !strapFastened) {

    Serial.println("RIDER VERIFICATION FAILED");

    return;
  }

  lastAccidentAlert = now;

  accidentMode = true;

  Serial.println();
  Serial.println("================================");
  Serial.println("POSSIBLE RIDER ACCIDENT DETECTED");
  Serial.println("================================");

  // Get automatic GPS coordinates
  String location = getGPSLocation();

  // 1) Tell the website FIRST (instant), then do the slow SMS
  sendEvent("FALL_DETECTED",
            "Possible rider accident. " + location,
            acceleration,
            true);

  // Prepare emergency message
  String message =
    "SMART HELMET EMERGENCY ALERT!\n"
    "Possible rider accident detected.\n"
    "Helmet: WORN\n"
    "Strap: FASTENED\n"
    "MQ3 Reading: " +
    String(alcoholValue) +
    "\nGPS Location: " + location;

  Serial.println("NEIGHBOUR NUMBER:");
  Serial.println(PHONE_NUMBER);

  Serial.println("EMERGENCY MESSAGE:");
  Serial.println(message);

  bool smsSent = sendSMS(message);

  if (smsSent) {

    Serial.println("EMERGENCY SMS SUBMITTED");

  } else {

    Serial.println("EMERGENCY SMS FAILED");
  }

  // 2) Tell the website whether the SMS went out
  sendEvent("SMS_RESULT",
            smsSent ? "Emergency SMS sent to neighbour"
                    : "Emergency SMS FAILED",
            0);

  Serial.println("================================");
}

// ============== MPU6050 PROCESSING ==============

void readMPU6050() {

  if (!mpuReady) {
    return;
  }

  sensors_event_t accel, gyro, temp;

  if (!mpu.getEvent(&accel, &gyro, &temp)) {
    return;
  }

  unsigned long now = millis();

  // Acceleration magnitude
  acceleration = sqrt(
    accel.acceleration.x * accel.acceleration.x +
    accel.acceleration.y * accel.acceleration.y +
    accel.acceleration.z * accel.acceleration.z
  );

  if (acceleration > accelPeak) {
    accelPeak = acceleration;
  }

  // Gyroscope conversion: rad/s to degrees/s
  float gx = gyro.gyro.x * 57.2958;
  float gy = gyro.gyro.y * 57.2958;
  float gz = gyro.gyro.z * 57.2958;

  // Rotation speed
  rotationSpeed = sqrt(
    gx * gx + gy * gy + gz * gz
  );

  // Start impact confirmation
  if (!impactCandidate &&
      helmetWorn &&
      strapFastened &&
      acceleration >= impactThreshold) {

    impactCandidate = true;

    multipleRotationDetected = false;

    rotationTravelDeg = 0;

    impactStartTime = now;

    lastRotationUpdate = now;

    Serial.println();
    Serial.println("IMPACT DETECTED");
    Serial.println("CHECKING ROTATION...");
  }

  // Check rotation during confirmation
  if (impactCandidate) {

    unsigned long elapsed =
      now - impactStartTime;

    unsigned long deltaTime =
      now - lastRotationUpdate;

    lastRotationUpdate = now;

    rotationTravelDeg +=
      rotationSpeed * (deltaTime / 1000.0);

    // Multiple rotations filter
    if (rotationTravelDeg >= MULTIPLE_ROTATION_LIMIT) {

      multipleRotationDetected = true;

      impactCandidate = false;

      Serial.println();
      Serial.println("MULTIPLE ROTATIONS DETECTED");

      Serial.println("ACCIDENT NOT CONFIRMED");

      Serial.println("NO EMERGENCY SMS SENT");
    }

    // Confirmation period completed
    else if (elapsed >= IMPACT_CONFIRM_WINDOW) {

      impactCandidate = false;

      if (helmetWorn && strapFastened) {

        Serial.println();
        Serial.println("POSSIBLE RIDER ACCIDENT CONFIRMED");

        handleAccident();

      } else {

        Serial.println("RIDER VERIFICATION FAILED");
      }
    }
  }
}

// ============== SERIAL MONITOR ==================

void displayStatus() {

  Serial.println();
  Serial.println("========================================");
  Serial.println("          SMART HELMET MONITOR");
  Serial.println("========================================");

  Serial.print("HELMET STATUS       : ");

  Serial.println(
    helmetWorn ? "WORN ON" : "WORN OFF"
  );

  Serial.print("STRAP STATUS        : ");

  Serial.println(
    strapFastened ? "FASTENED" : "NOT FASTENED"
  );

  Serial.print("MQ3 SENSOR VALUE    : ");

  Serial.println(alcoholValue);

  Serial.print("ALCOHOL STATUS      : ");

  Serial.println(
    alcoholDetected ?
    "ALCOHOL DETECTED" :
    "NO ALCOHOL DETECTED"
  );

  Serial.print("MPU6050 STATUS      : ");

  Serial.println(mpuReady ? "CONNECTED" : "ERROR");

  Serial.print("ACCELERATION        : ");

  Serial.print(acceleration, 2);

  Serial.println(" m/s^2");

  Serial.print("ROTATION SPEED      : ");

  Serial.print(rotationSpeed, 2);

  Serial.println(" deg/sec");

  Serial.print("ROTATION TRAVEL     : ");

  Serial.print(rotationTravelDeg, 2);

  Serial.println(" degrees");

  Serial.print("GPS STATUS          : ");

  if (gps.location.isValid() &&
      gps.location.age() < GPS_MAX_AGE) {

    Serial.println("LOCATION AVAILABLE");

    Serial.print("LATITUDE            : ");

    Serial.println(gps.location.lat(), 6);

    Serial.print("LONGITUDE           : ");

    Serial.println(gps.location.lng(), 6);

  } else {

    Serial.println("WAITING FOR GPS FIX");
  }

  Serial.print("GSM MODULE          : ");

  if (!gsmResponding) {
    Serial.println("NOT RESPONDING");
  } else {
    Serial.print(gsmRegistered ? "NETWORK OK" : "NO NETWORK");
    Serial.print(", SIGNAL ");
    Serial.println(gsmSignal);
  }

  Serial.print("WIFI                : ");

  Serial.println(
    WiFi.status() == WL_CONNECTED ? "CONNECTED" : "NOT CONNECTED"
  );

  Serial.print("WEBSITE LINK        : ");

  Serial.println(wsConnected ? "ONLINE" : "OFFLINE");

  Serial.println("----------------------------------------");

  Serial.print("OVERALL STATUS      : ");

  Serial.println(
    readyToGo ? "READY TO GO" : "SAFETY ALERT"
  );

  Serial.print("ACCIDENT STATUS     : ");

  if (impactCandidate) {

    Serial.println("CHECKING IMPACT AND ROTATION");

  } else if (multipleRotationDetected) {

    Serial.println("NOT CONFIRMED - MULTIPLE ROTATIONS");

  } else if (accidentMode) {

    Serial.println("POSSIBLE ACCIDENT ALERT SENT");

  } else {

    Serial.println("NO ACCIDENT DETECTED");
  }

  Serial.println("========================================");
}

// ============== SETUP ===========================

void setup() {

  Serial.begin(115200);

  // Sensor pins
  pinMode(IR_PIN, INPUT);

  pinMode(STRAP_PIN, INPUT_PULLUP);

  pinMode(LED_PIN, OUTPUT);

  digitalWrite(LED_PIN, LOW);

  analogReadResolution(12);

  analogSetPinAttenuation(MQ3_PIN, ADC_11db);

  // MPU6050 initialization
  Wire.begin(MPU_SDA, MPU_SCL);

  if (mpu.begin()) {

    mpuReady = true;

    mpu.setAccelerometerRange(MPU6050_RANGE_8_G);

    mpu.setGyroRange(MPU6050_RANGE_500_DEG);

    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);

    Serial.println("MPU6050 CONNECTED");

  } else {

    Serial.println("MPU6050 NOT DETECTED");
  }

  // GPS initialization
  gpsSerial.begin(
    9600,
    SERIAL_8N1,
    GPS_RX,
    GPS_TX
  );

  Serial.println("NEO-6M GPS INITIALIZED");

  // GSM initialization
  gsm.begin(
    9600,
    SERIAL_8N1,
    GSM_RX,
    GSM_TX
  );

  delay(1500);

  gsm.println("AT");
  readGSM(1500);

  gsm.println("ATE0");
  readGSM(500);

  gsm.println("AT+CMGF=1");
  readGSM(1000);

  gsm.println("AT+CREG?");
  readGSM(1500);

  gsm.println("AT+CSQ");
  readGSM(500);

  // Website link: queue + network task on core 0
  outQueue = xQueueCreate(12, sizeof(OutMsg));

  xTaskCreatePinnedToCore(
    networkTask,
    "networkTask",
    16384,          // big stack: needed for SSL (wss://) on Render
    NULL,
    1,
    NULL,
    0               // core 0 (the main loop runs on core 1)
  );

  Serial.println();
  Serial.println("========================================");
  Serial.println("       ESP32 SMART HELMET STARTED");
  Serial.println("========================================");
}

// ============== MAIN LOOP =======================

void loop() {

  unsigned long now = millis();

  // GPS continuous update
  updateGPS();

  // GSM status check (non-blocking)
  pollGSM();

  // Commands from the website
  if (resetRequested) {
    resetRequested = false;
    handleResetCommand();
  }

  if (helloPending) {
    helloPending = false;
    sendHello();
  }

  // Read IR, strap and MQ3
  if (now - lastSensorRead >= SENSOR_INTERVAL) {

    lastSensorRead = now;

    readSensors();

    reportStateChanges();
  }

  // MPU6050 continuous monitoring
  if (now - lastMPURead >= MPU_INTERVAL) {

    lastMPURead = now;

    readMPU6050();
  }

  // Live data to the website
  if (now - lastTelemetrySent >= TELEMETRY_INTERVAL) {

    lastTelemetrySent = now;

    sendTelemetry();
  }

  // Serial monitor dashboard
  if (now - lastDisplay >= DISPLAY_INTERVAL) {

    lastDisplay = now;

    displayStatus();
  }

  // Alcohol warning SMS
  if (alcoholDetected &&
      (lastAlcoholAlert == 0 ||
       now - lastAlcoholAlert >= ALCOHOL_ALERT_INTERVAL)) {

    lastAlcoholAlert = now;

    String message =
      "SMART HELMET WARNING: MQ3 threshold exceeded. "
      "Reading: " + String(alcoholValue);

    bool sent = sendSMS(message);

    sendEvent("SMS_RESULT",
              sent ? "Alcohol warning SMS sent"
                   : "Alcohol warning SMS FAILED",
              0);
  }

  // LED warning
  ledWarningActive = (!readyToGo || accidentMode || impactCandidate);

  if (ledWarningActive) {

    blinkLED();

  } else {

    ledState = false;

    digitalWrite(LED_PIN, LOW);
  }
}
