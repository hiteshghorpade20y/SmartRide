const { z } = require("zod");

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
  // Optional GPS fields (NEO-6M on the helmet)
  gpsFix: z.boolean().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  satellites: z.number().int().min(0).max(60).optional(),
  speedKmph: z.number().min(0).max(500).optional(),
  // Optional GSM module status
  gsmOk: z.boolean().optional(),
  gsmRegistered: z.boolean().optional(),
  gsmSignal: z.number().int().min(0).max(31).optional(),
  // Optional: helmet tells the website which sensors are fitted
  strapInstalled: z.boolean().optional(),
  gpsInstalled: z.boolean().optional(),
});

const eventSchema = z.object({
  type: z.literal("event"),
  event: z.enum([
    "FALL_DETECTED",
    "SMS_RESULT",
    "ALCOHOL_BLOCK",
    "SENSOR_FAULT",
    "HELMET_WORN",
    "HELMET_REMOVED",
    "STRAP_LOCKED",
    "STRAP_OPEN",
    "DEVICE_HELLO",
  ]),
  message: z.string().max(200).optional(),
  accel: z.number().optional(),
  // Optional GPS location attached to FALL_DETECTED
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

const commandSchema = z.object({
  command: z.enum(["RESET_ALERT"]),
});

const configUpdateSchema = z.object({
  alcoholLimit: z.number().int().min(0).max(4095).optional(),
  impactLimit: z.number().min(10).max(78).optional(),
  impactConfirmCount: z.number().int().min(1).max(10).optional(),
}).refine(
  (data) =>
    data.alcoholLimit !== undefined ||
    data.impactLimit !== undefined ||
    data.impactConfirmCount !== undefined,
  { message: "At least one config field must be provided" }
);

module.exports = {
  telemetrySchema,
  eventSchema,
  commandSchema,
  configUpdateSchema,
};
