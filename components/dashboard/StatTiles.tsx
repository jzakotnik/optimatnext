import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { Bike, Car, Leaf, SunMedium, Thermometer, Zap, Fuel } from "lucide-react";
import StatTile from "./StatTile";
import { toneForRange } from "@/lib/tone";
import type { CacheEntry } from "@/lib/cache/types";
import type { TrafficData } from "@/lib/sources/traffic";
import type { WeatherData } from "@/lib/sources/weather";
import type { ElectricityMapsData } from "@/lib/sources/electricitymaps";
import type { EnergyData } from "@/lib/sources/energy";
import type { TibberData } from "@/lib/sources/tibber";
import type { FuelData } from "@/lib/sources/fuel";

export function TrafficTile({ entry }: { entry?: CacheEntry<TrafficData> }) {
  const minutes = entry?.data?.minutes;
  return (
    <StatTile
      icon={Car}
      value={`${minutes} Min`}
      label="Verkehr KfW"
      noData={minutes == null}
      stale={entry?.stale}
    />
  );
}

export function WeatherTile({ entry }: { entry?: CacheEntry<WeatherData> }) {
  const temp = entry?.data?.temperatureC;
  return (
    <StatTile
      icon={Thermometer}
      value={`${temp} °C`}
      label="Temperatur"
      noData={temp == null}
      tone={temp != null ? toneForRange(temp, 10, 20) : undefined}
      stale={entry?.stale}
    />
  );
}

export function ElectricityTile({
  entry,
}: {
  entry?: CacheEntry<ElectricityMapsData>;
}) {
  const percent = entry?.data?.renewablePercentage;
  return (
    <StatTile
      icon={Leaf}
      value={`${percent} %`}
      label={`Grünstrom${entry?.data?.isEstimated ? " (geschätzt)" : ""}`}
      noData={percent == null}
      tone={percent != null ? toneForRange(percent, 25, 50, true) : undefined}
      stale={entry?.stale}
    />
  );
}

export function EnergyTile({ entry }: { entry?: CacheEntry<EnergyData> }) {
  const data = entry?.data;
  return (
    <StatTile
      icon={SunMedium}
      value={data ? `${data.ppv} W` : "–"}
      label="PV Leistung"
      detail={data ? `Netz ${data.pgrid} W · Akku ${data.soc}%` : undefined}
      noData={!data}
      tone={data ? toneForRange(data.pgrid, 80, 300, false) : undefined}
      stale={entry?.stale}
    />
  );
}

export function TibberTile({ entry }: { entry?: CacheEntry<TibberData> }) {
  const data = entry?.data;
  return (
    <StatTile
      icon={Zap}
      value={data ? `${data.currentCt} ct` : "–"}
      label="Strompreis"
      detail={
        data
          ? `${data.todayLow}-${data.todayHigh} ct heute`
          : undefined
      }
      noData={!data}
      tone={
        data
          ? toneForRange(
              data.currentCt,
              (data.todayHigh + data.todayLow) / 3,
              (data.todayHigh + data.todayLow) / 1.5,
            )
          : undefined
      }
      stale={entry?.stale}
    />
  );
}

export function FuelTile({ entry }: { entry?: CacheEntry<FuelData> }) {
  const price = entry?.data?.price;
  return (
    <StatTile
      icon={Fuel}
      value={price != null ? `${price.toFixed(2)} €` : "–"}
      label="E10 Königstein"
      noData={price == null}
      stale={entry?.stale}
    />
  );
}

/** Days until the next 1 May (the big bike race). */
function daysUntilFirstOfMay(now: Date = new Date()): number {
  const today = dayjs(now).startOf("day");
  let race = dayjs(new Date(today.year(), 4, 1));
  if (race.isBefore(today)) race = race.add(1, "year");
  return race.diff(today, "day");
}

export function RaceCountdownTile() {
  // Null until mounted: server and client may disagree on the date/timezone,
  // which would cause a hydration mismatch.
  const [days, setDays] = useState<number | null>(null);

  useEffect(() => {
    const update = () => setDays(daysUntilFirstOfMay());
    update();
    const interval = setInterval(update, 60 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <StatTile
      icon={Bike}
      value={days === 0 ? "Heute!" : `${days} ${days === 1 ? "Tag" : "Tage"}`}
      label="bis zum 1. Mai – Radrennen"
      noData={days == null}
      tone="good"
    />
  );
}
