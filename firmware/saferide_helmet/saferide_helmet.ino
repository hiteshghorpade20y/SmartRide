/*
 * SAFERide Smart Helmet — ESP32 Firmware
 * 
 * Hardware:
 *   - ESP32-WROOM-32
 *   - MPU6050 6-axis accelerometer/gyroscope (I2C: SDA=21, SCL=22)
 *   - MQ-3 Alcohol Sensor (AO connected to ADC1 pin GPIO34 with voltage divider)
 *   - Helmet IR / touch sensor (GPIO25)
 *   - Chin strap buckle sensor (GPIO26)
 *   - Ignition Relay (GPIO27, active LOW / HIGH depending on relay board)
 *   - Rear Warning LED (GPIO33)
 *   - SIM800A GSM Module (HardwareSerial2: RX=16, TX=17)
 *
 * Requirements:
 *   - ArduinoJson (v6 or v7)
 *   - WebSockets by Markus Sattler
 *   - Adafruit MPU6050 & Adafruit Unified Sensor
 */

#include <WiFi.h>
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <WebSocketsClient.h>
#include <ArduinoJson.h>

// ================= PINS CONFIGURATION =================
#define ALCOHOL_PIN     34    // ADC1: Safe to use with active WiFi!
#define HELMET_SW_PIN   25    // Touch/IR sensor for helmet worn detection
#define STRAP_SW_PIN    26    // Buckle microswitch for strap locked detection
#define RELAY_PIN       27    // Bike ignition cut-off relay
#define REAR_LED_PIN    33    // High-visibility rear warning LED
#define GSM_RX_PIN      16    // ESP32 RX2 connects to SIM800A TXD
#define GSM_TX_PIN      17    // ESP32 TX2 connects to SIM800A RXD

// ================= NETWORK & SERVER CREDENTIALS =================
const char *WIFI_SSID    = "YOUR_WIFI_SSID";
const char *WIFI_PASS    = "YOUR_WIFI_PASSWORD";
const char *WS_HOST      = "192.168.1.10";      // Backend server IP or hostname
const uint16_t WS_PORT   = 4000;
const char *WS_PATH      = "/device?deviceId=SAFERIDE-01";
const char *DEVICE_KEY   = "saferide-secret-key-12345"; // Must match backend DEVICE_KEY

// Emergency contact phone number (kept strictly local on helmet for privacy & safety)
const char *EMERGENCY_PHONE = "+919876543210";

// ================= OBJECTS & RUNTIME STATE =================
Adafruit_MPU6050 mpu;
WebSocketsClient ws;
HardwareSerial gsmSerial(2);

// Runtime configurable thresholds (updated live via dashboard / config WebSocket messages)
int   alcoholLimit       = 1800;
float impactLimit        = 25.0;  // m/s^2 (~2.55 g)
int   impactConfirmCount = 3;

// Sensor states
bool mpuAvailable        = false;
bool helmetWorn          = false;
bool strapLocked         = false;
bool alcoholDetected     = false;
int  alcoholAdc          = 0;
float totalAcceleration  = 9.8;
float accelPeak          = 0.0;
bool relayEnabled        = false;

// Edge detection states
bool prevHelmet          = false;
bool prevStrap           = false;
bool prevAlcohol         = false;

// Alert flags
bool fallAlertSent       = false;
int  impactConsecutiveCount = 0;

unsigned long lastTelemetryTime = 0;
const unsigned long TELEMETRY_INTERVAL = 1000; // 1 Hz stream

// ================= FORWARD DECLARATIONS =================
void sendEvent(const char *event, const char *message, float accelVal);
void emergencyAlert(const char *reason, float peakVal);
bool sendSMS(const String &text);
void serviceNetwork();

// ================= WEBSOCKET HANDLER =================
void onWsEvent(WStype_t type, uint8_t *payload, size_t length)
{
  switch (type) {
    case WStype_CONNECTED:
      Serial.println("[WS] Connected to SAFERide Gateway");
      sendEvent("DEVICE_HELLO", "Helmet connected to backend", 0);
      break;

    case WStype_DISCONNECTED:
      Serial.println("[WS] Disconnected from SAFERide Gateway");
      break;

    case WStype_TEXT: {
      JsonDocument doc;
      DeserializationError err = deserializeJson(doc, payload, length);
      if (err) {
        Serial.printf("[WS] JSON parse error: %s\n", err.c_str());
        return;
      }

      const char *t = doc["type"];
      if (!t) return;

      if (!strcmp(t, "config")) {
        alcoholLimit       = doc["alcoholLimit"]       | alcoholLimit;
        impactLimit        = doc["impactLimit"]        | impactLimit;
        impactConfirmCount = doc["impactConfirmCount"] | impactConfirmCount;
        Serial.printf("[WS] Applied new thresholds: alcoholLimit=%d, impactLimit=%.2f, impactConfirmCount=%d\n",
                      alcoholLimit, impactLimit, impactConfirmCount);
      }
      else if (!strcmp(t, "command")) {
        const char *cmd = doc["command"] | "";
        if (!strcmp(cmd, "RESET_ALERT")) {
          Serial.println("[WS] Received RESET_ALERT command! Resetting alert state.");
          fallAlertSent = false;
          impactConsecutiveCount = 0;
          digitalWrite(REAR_LED_PIN, LOW);
        }
      }
      break;
    }

    default:
      break;
  }
}

// ================= NETWORK INITIALIZATION =================
void networkSetup()
{
  Serial.print("[WiFi] Connecting to: ");
  Serial.println(WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS); // Non-blocking startup

  String authHeader = String("x-device-key: ") + DEVICE_KEY;
  ws.setExtraHeaders(authHeader.c_str());
  ws.begin(WS_HOST, WS_PORT, WS_PATH);
  ws.onEvent(onWsEvent);
  ws.setReconnectInterval(3000);
  ws.enableHeartbeat(15000, 3000, 2); // Ping every 15s, timeout 3s, 2 misses
}

void serviceNetwork()
{
  ws.loop();
}

// ================= TELEMETRY & EVENT TRANSMISSION =================
void sendTelemetry(bool worn, bool locked, int alcohol, bool alcoholState,
                   float accelVal, bool monitoringState, bool relayState)
{
  if (!ws.isConnected()) return;

  JsonDocument doc;
  doc["type"]            = "telemetry";
  doc["uptimeMs"]        = millis();
  doc["helmetWorn"]      = worn;
  doc["strapLocked"]     = locked;
  doc["alcoholAdc"]      = alcohol;
  doc["alcoholDetected"] = alcoholState;
  doc["accel"]           = accelVal;
  doc["accelPeak"]       = accelPeak;
  doc["mpuOk"]           = mpuAvailable;
  doc["monitoring"]      = monitoringState;
  doc["relayEnabled"]    = relayState;
  doc["rearLed"]         = digitalRead(REAR_LED_PIN) == HIGH;

  char buf[340];
  size_t n = serializeJson(doc, buf, sizeof(buf));
  ws.sendTXT((uint8_t *)buf, n);

  accelPeak = accelVal; // Reset peak after sending
}

void sendEvent(const char *event, const char *message, float accelVal)
{
  if (!ws.isConnected()) return;

  JsonDocument doc;
  doc["type"]    = "event";
  doc["event"]   = event;
  doc["message"] = message;
  doc["accel"]   = accelVal;

  char buf[256];
  size_t n = serializeJson(doc, buf, sizeof(buf));
  ws.sendTXT((uint8_t *)buf, n);
}

// ================= GSM SMS UTILITY =================
// Non-blocking GSM helper servicing network during modem wait loops
bool sendSMS(const String &text)
{
  Serial.println("[GSM] Initiating emergency SMS...");
  gsmSerial.println("AT+CMGF=1"); // Set SMS to text mode
  
  unsigned long start = millis();
  while (millis() - start < 1000) {
    serviceNetwork();
    delay(10);
  }

  gsmSerial.print("AT+CMGS=\"");
  gsmSerial.print(EMERGENCY_PHONE);
  gsmSerial.println("\"");

  start = millis();
  while (millis() - start < 1000) {
    serviceNetwork();
    delay(10);
  }

  gsmSerial.print(text);
  gsmSerial.write(26); // Ctrl+Z to send

  start = millis();
  bool acknowledged = false;
  while (millis() - start < 15000) { // SIM800 takes up to 10-15s
    serviceNetwork();
    if (gsmSerial.available()) {
      String response = gsmSerial.readString();
      if (response.indexOf("OK") != -1 || response.indexOf("+CMGS") != -1) {
        acknowledged = true;
        break;
      }
    }
    delay(20);
  }

  Serial.printf("[GSM] SMS result: %s\n", acknowledged ? "SUCCESS" : "TIMEOUT/FAILED");
  return acknowledged;
}

// ================= EMERGENCY ALERT DISPATCH =================
void emergencyAlert(const char *reason, float peakVal)
{
  // 1) Safety first: engage visual warning & cut off bike ignition immediately
  digitalWrite(REAR_LED_PIN, HIGH);
  digitalWrite(RELAY_PIN, LOW); // Relay cut off
  relayEnabled = false;

  Serial.printf("\n🚨 EMERGENCY: %s (Peak: %.2f m/s^2)\n", reason, peakVal);

  // 2) PUSH TO WEBSOCKET FIRST before executing blocking GSM modem calls!
  sendEvent("FALL_DETECTED", reason, peakVal);
  for (int i = 0; i < 5; i++) {
    serviceNetwork();
    delay(10);
  }

  // 3) Then dispatch SMS fallback
  String smsMsg = "ALERT: SAFERide Smart Helmet detected an accident or severe fall! Peak impact: ";
  smsMsg += String(peakVal, 1);
  smsMsg += " m/s^2. Please check on rider immediately.";

  bool sent = sendSMS(smsMsg);

  // 4) Report SMS transmission outcome to backend
  sendEvent("SMS_RESULT", sent ? "SMS sent to emergency contact" : "SMS delivery failed", 0);
}

// ================= SETUP =================
void setup()
{
  Serial.begin(115200);
  delay(500);
  Serial.println("\n--- SAFERide Smart Helmet Initializing ---");

  pinMode(HELMET_SW_PIN, INPUT_PULLUP);
  pinMode(STRAP_SW_PIN, INPUT_PULLUP);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(REAR_LED_PIN, OUTPUT);

  digitalWrite(RELAY_PIN, LOW); // Start with ignition locked
  digitalWrite(REAR_LED_PIN, LOW);

  // Initialize GSM UART
  gsmSerial.begin(9600, SERIAL_8N1, GSM_RX_PIN, GSM_TX_PIN);

  // Initialize MPU6050
  Wire.begin(21, 22);
  if (!mpu.begin()) {
    Serial.println("[MPU6050] Failed to locate sensor!");
    mpuAvailable = false;
  } else {
    Serial.println("[MPU6050] Initialized successfully (+/- 8g scale)");
    mpuAvailable = true;
    mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
  }

  // Network & WebSocket setup
  networkSetup();
}

// ================= MAIN LOOP =================
void loop()
{
  // 1. Keep WebSocket and network serviced continuously
  serviceNetwork();

  // 2. Read Sensors
  helmetWorn = (digitalRead(HELMET_SW_PIN) == LOW); // Active LOW with pullup
  strapLocked = (digitalRead(STRAP_SW_PIN) == LOW);

  alcoholAdc = analogRead(ALCOHOL_PIN);
  alcoholDetected = (alcoholAdc > alcoholLimit);

  // Read MPU6050
  if (mpuAvailable) {
    sensors_event_t a, g, temp;
    mpu.getEvent(&a, &g, &temp);
    totalAcceleration = sqrt(a.acceleration.x * a.acceleration.x +
                             a.acceleration.y * a.acceleration.y +
                             a.acceleration.z * a.acceleration.z);
  } else {
    totalAcceleration = 9.81;
  }

  if (totalAcceleration > accelPeak) {
    accelPeak = totalAcceleration;
  }

  // 3. Fall / Impact Confirmation Logic
  if (totalAcceleration > impactLimit && !fallAlertSent) {
    impactConsecutiveCount++;
    if (impactConsecutiveCount >= impactConfirmCount) {
      fallAlertSent = true;
      emergencyAlert("Possible fall or strong impact detected", accelPeak);
    }
  } else if (totalAcceleration < (impactLimit * 0.8)) {
    impactConsecutiveCount = 0;
  }

  // 4. Edge Detection for State Changes (fire events immediately on change)
  if (helmetWorn != prevHelmet) {
    sendEvent(helmetWorn ? "HELMET_WORN" : "HELMET_REMOVED",
              helmetWorn ? "Helmet worn on head" : "Helmet taken off",
              0);
    prevHelmet = helmetWorn;
  }

  if (strapLocked != prevStrap) {
    sendEvent(strapLocked ? "STRAP_LOCKED" : "STRAP_OPEN",
              strapLocked ? "Chin strap locked" : "Chin strap unbuckled",
              0);
    prevStrap = strapLocked;
  }

  if (alcoholDetected && !prevAlcohol && helmetWorn && strapLocked) {
    sendEvent("ALCOHOL_BLOCK", "Alcohol detected above safety threshold", 0);
  }
  prevAlcohol = alcoholDetected;

  // 5. Ignition Relay Logic
  // Bike is only allowed to start if:
  // - Helmet is worn
  // - Strap is securely locked
  // - No alcohol detected
  // - MPU6050 is functioning
  // - No active unacknowledged fall alert
  relayEnabled = (helmetWorn && strapLocked && !alcoholDetected && mpuAvailable && !fallAlertSent);
  digitalWrite(RELAY_PIN, relayEnabled ? HIGH : LOW);

  // 6. Regular 1 Hz Telemetry Transmission
  unsigned long currentMillis = millis();
  if (currentMillis - lastTelemetryTime >= TELEMETRY_INTERVAL) {
    lastTelemetryTime = currentMillis;
    bool monitoring = helmetWorn && strapLocked;
    sendTelemetry(helmetWorn, strapLocked, alcoholAdc, alcoholDetected,
                  totalAcceleration, monitoring, relayEnabled);
  }

  delay(10);
}
