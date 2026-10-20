DO $$ BEGIN
    CREATE TYPE event_severity AS ENUM ('info', 'warning', 'critical');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE event_type AS ENUM (
      'FALL_DETECTED', 'SMS_RESULT', 'ALCOHOL_BLOCK', 'SENSOR_FAULT',
      'HELMET_WORN', 'HELMET_REMOVED', 'STRAP_LOCKED', 'STRAP_OPEN',
      'DEVICE_HELLO', 'DEVICE_ONLINE', 'DEVICE_OFFLINE', 'ALERT_ACKNOWLEDGED'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS devices (
  id               SERIAL PRIMARY KEY,
  device_id        TEXT UNIQUE NOT NULL,                 -- 'SAFERIDE-01'
  name             TEXT NOT NULL DEFAULT 'SAFERide Helmet',
  firmware_version TEXT,
  last_seen_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS device_config (
  device_id            INT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
  alcohol_limit        INT          NOT NULL DEFAULT 1800 CHECK (alcohol_limit BETWEEN 0 AND 4095),
  impact_limit         NUMERIC(5,2) NOT NULL DEFAULT 25.00 CHECK (impact_limit BETWEEN 10 AND 78),
  impact_confirm_count INT          NOT NULL DEFAULT 3    CHECK (impact_confirm_count BETWEEN 1 AND 10),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ride_sessions (
  id             BIGSERIAL PRIMARY KEY,
  device_id      INT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at       TIMESTAMPTZ,                            -- NULL while ongoing
  max_accel      REAL NOT NULL DEFAULT 0,
  fall_detected  BOOLEAN NOT NULL DEFAULT false,
  alcohol_blocks INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sessions_device_started ON ride_sessions (device_id, started_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_open_session ON ride_sessions (device_id) WHERE ended_at IS NULL;

CREATE TABLE IF NOT EXISTS telemetry (
  id               BIGSERIAL PRIMARY KEY,
  device_id        INT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  session_id       BIGINT REFERENCES ride_sessions(id) ON DELETE SET NULL,
  recorded_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  helmet_worn      BOOLEAN NOT NULL,
  strap_locked     BOOLEAN NOT NULL,
  alcohol_adc      INT NOT NULL,
  alcohol_detected BOOLEAN NOT NULL,
  accel            REAL NOT NULL,
  accel_peak       REAL NOT NULL,
  mpu_ok           BOOLEAN NOT NULL,
  monitoring       BOOLEAN NOT NULL,
  relay_enabled    BOOLEAN NOT NULL,
  rear_led         BOOLEAN NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_telemetry_device_time ON telemetry (device_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_session     ON telemetry (session_id);

CREATE TABLE IF NOT EXISTS events (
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
CREATE INDEX IF NOT EXISTS idx_events_device_time ON events (device_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_type        ON events (type);
CREATE INDEX IF NOT EXISTS idx_events_unack_crit  ON events (device_id) WHERE severity = 'critical' AND acknowledged_at IS NULL;

-- seed the one helmet
INSERT INTO devices (device_id) VALUES ('SAFERIDE-01') ON CONFLICT (device_id) DO NOTHING;
INSERT INTO device_config (device_id) SELECT id FROM devices WHERE device_id = 'SAFERIDE-01' ON CONFLICT (device_id) DO NOTHING;
