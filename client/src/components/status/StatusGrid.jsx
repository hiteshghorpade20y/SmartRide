import React from "react";
import { useDeviceState } from "../../hooks/useDeviceState";
import { HelmetCard } from "./HelmetCard";
import { StrapCard } from "./StrapCard";
import { AlcoholCard } from "./AlcoholCard";
import { ImpactCard } from "./ImpactCard";
import { RelayCard } from "./RelayCard";
import { SystemCard } from "./SystemCard";
import { LocationCard } from "./LocationCard";
import { GsmCard } from "./GsmCard";

export function StatusGrid({ configLimit = 1800, impactLimit = 25.0 }) {
  const { state } = useDeviceState();
  const { online, lastSeen, telemetry, activeAlert } = state;

  const t = telemetry || {};

  // Compute interlock reasons
  const reasons = [];
  if (!t.helmetWorn) reasons.push("Helmet head contact sensor absent");
  if (t.strapInstalled !== false && !t.strapLocked) reasons.push("Chin strap buckle unlatched");
  if (t.alcoholDetected || (t.alcoholAdc !== undefined && t.alcoholAdc > configLimit)) {
    reasons.push("Alcohol concentration exceeds safety limit");
  }
  if (t.mpuOk === false) reasons.push("MPU accelerometer communication failure");
  if (activeAlert) reasons.push("Active fall alert pending manual acknowledgment & reset");

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
      <HelmetCard worn={t.helmetWorn} online={online} />
      <StrapCard locked={t.strapLocked} online={online} installed={t.strapInstalled} />
      <AlcoholCard
        value={t.alcoholAdc || 0}
        limit={configLimit}
        detected={t.alcoholDetected}
        online={online}
      />
      <ImpactCard
        accel={t.accel || 9.81}
        peak={t.accelPeak || t.accel || 9.81}
        limit={impactLimit}
        online={online}
      />
      <RelayCard
        enabled={t.relayEnabled}
        reasons={reasons}
        online={online}
      />
      <SystemCard
        mpuOk={t.mpuOk !== undefined ? t.mpuOk : true}
        rearLed={t.rearLed}
        uptimeMs={t.uptimeMs || 0}
        lastSeen={lastSeen}
        online={online}
      />
      <GsmCard
        gsmOk={t.gsmOk}
        gsmRegistered={t.gsmRegistered}
        gsmSignal={t.gsmSignal}
        online={online}
      />
      {t.gpsInstalled !== false && (
      <LocationCard
        gpsFix={t.gpsFix}
        lat={t.lat}
        lng={t.lng}
        satellites={t.satellites}
        speedKmph={t.speedKmph}
        online={online}
      />
      )}
    </div>
  );
}
