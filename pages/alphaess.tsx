import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import {
  BatteryCharging,
  CalendarClock,
  ChartLine,
  Gauge,
  Plug,
  RefreshCw,
  Sun,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* API helper                                                          */
/* ------------------------------------------------------------------ */

interface ApiResult<T = any> {
  ok: boolean;
  message: string | null;
  data: T;
}

const TOKEN_KEY = "alphaess-control-token";

async function api<T = any>(
  action: string,
  opts: { query?: Record<string, string>; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const qs = new URLSearchParams({ action, ...(opts.query ?? {}) });
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
  if (token) headers["x-control-token"] = token;
  const res = await fetch(`/api/alphaess?${qs}`, {
    method: opts.body !== undefined ? "POST" : "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  return {
    ok: res.ok && json.ok !== false,
    message: json.message ?? json.error ?? (res.ok ? null : `HTTP ${res.status}`),
    data: json.data ?? null,
  };
}

/** Loads a read action once and exposes reload. */
function useRead<T = any>(action: string, query?: Record<string, string>) {
  const [state, setState] = useState<{
    loading: boolean;
    error: string | null;
    data: T | null;
  }>({ loading: true, error: null, data: null });
  const key = JSON.stringify(query ?? {});
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const r = await api<T>(action, { query: JSON.parse(key) });
      setState({
        loading: false,
        error: r.ok ? null : (r.message ?? "Fehler"),
        data: r.ok ? r.data : null,
      });
    } catch (e) {
      setState({ loading: false, error: (e as Error).message, data: null });
    }
  }, [action, key]);
  useEffect(() => {
    load();
  }, [load]);
  return { ...state, reload: load };
}

/* ------------------------------------------------------------------ */
/* Small UI bits                                                       */
/* ------------------------------------------------------------------ */

const inputCls =
  "rounded-md border border-(--color-panel-border) bg-(--color-bg) px-2 py-1 text-base text-(--color-fg) focus:border-(--color-accent) focus:outline-none";
const btnCls =
  "inline-flex items-center gap-2 rounded-md border border-(--color-panel-border) px-3 py-1.5 text-base font-semibold hover:border-(--color-accent) disabled:opacity-50";
const primaryCls = cn(btnCls, "bg-(--color-accent) text-black border-transparent");

function Section({
  icon: Icon,
  title,
  onReload,
  children,
}: {
  icon: typeof Sun;
  title: string;
  onReload?: () => void;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <Icon className="size-6 text-(--color-accent)" strokeWidth={2.25} />
        <CardTitle className="flex-1 text-xl">{title}</CardTitle>
        {onReload && (
          <button onClick={onReload} className={btnCls} title="Neu laden">
            <RefreshCw className="size-4" />
          </button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function Notice({ error, ok }: { error?: string | null; ok?: string | null }) {
  if (error) return <p className="text-(--color-bad)">{error}</p>;
  if (ok) return <p className="text-(--color-good)">{ok}</p>;
  return null;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm text-(--color-fg-muted)">
      {label}
      {children}
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-base">
      <input
        type="checkbox"
        className="size-5 accent-(--color-accent)"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function TimeInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      type="time"
      step={900}
      className={inputCls}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** Runs a write action and tracks result text. */
function useWrite() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const run = async (action: string, body: unknown, success = "Gespeichert ✓") => {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const r = await api(action, { body });
      if (r.ok) setOk(success);
      else setError(r.message ?? "Fehler");
      return r.ok;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, ok, run };
}

const n = (v: unknown, digits = 0) =>
  typeof v === "number" ? v.toLocaleString("de-DE", { maximumFractionDigits: digits }) : "–";

/* ------------------------------------------------------------------ */
/* Live + summary                                                      */
/* ------------------------------------------------------------------ */

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-lg border border-(--color-panel-border) px-3 py-2">
      <div className="text-sm text-(--color-fg-muted)">{label}</div>
      <div className="text-2xl font-bold">
        {value} <span className="text-base font-normal text-(--color-fg-muted)">{unit}</span>
      </div>
    </div>
  );
}

function LiveSection() {
  const live = useRead<any>("lastPower");
  const sum = useRead<any>("summary");
  const ess = useRead<any>("essList");
  const l = live.data;
  const s = sum.data;
  const sys = Array.isArray(ess.data) ? ess.data[0] : null;

  useEffect(() => {
    const t = setInterval(live.reload, 30000);
    return () => clearInterval(t);
  }, [live.reload]);

  const gridLabel = l ? (l.pgrid >= 0 ? "Netzbezug" : "Einspeisung") : "Netz";
  const batLabel = l ? (l.pbat >= 0 ? "Batterie (Entladen)" : "Batterie (Laden)") : "Batterie";

  return (
    <Section
      icon={Gauge}
      title="Live & Tagesbilanz"
      onReload={() => {
        live.reload();
        sum.reload();
        ess.reload();
      }}
    >
      <Notice error={live.error ?? sum.error} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="PV" value={n(l?.ppv)} unit="W" />
        <Stat label="Verbrauch" value={n(l?.pload)} unit="W" />
        <Stat label={gridLabel} value={n(l ? Math.abs(l.pgrid) : undefined)} unit="W" />
        <Stat label={batLabel} value={n(l ? Math.abs(l.pbat) : undefined)} unit="W" />
        <Stat label="SOC" value={n(l?.soc, 1)} unit="%" />
        <Stat label="Wallbox" value={n(l?.pev)} unit="W" />
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="PV heute" value={n(s?.epvtoday, 1)} unit="kWh" />
        <Stat label="Verbrauch heute" value={n(s?.eload, 1)} unit="kWh" />
        <Stat label="Eingespeist" value={n(s?.eoutput, 1)} unit="kWh" />
        <Stat label="Bezogen" value={n(s?.einput, 1)} unit="kWh" />
        <Stat label="Batt. geladen" value={n(s?.echarge, 1)} unit="kWh" />
        <Stat label="Batt. entladen" value={n(s?.edischarge, 1)} unit="kWh" />
        <Stat label="Autarkie" value={n(s?.eselfSufficiency, 0)} unit="%" />
        <Stat label="Eigenverbrauch" value={n(s?.eselfConsumption, 0)} unit="%" />
        <Stat label="Ertrag heute" value={n(s?.todayIncome, 2)} unit={s?.moneyType ?? ""} />
        <Stat label="PV gesamt" value={n(s?.epvtotal, 0)} unit="kWh" />
      </div>
      {sys && (
        <p className="text-sm text-(--color-fg-muted)">
          {sys.sysSn} · Wechselrichter {sys.minv ?? "–"} ({n(sys.poinv)} W) · Batterie{" "}
          {sys.mbat ?? "–"} ({n(sys.cobat, 1)} kWh, nutzbar {n(sys.usCapacity)} %) · EMS{" "}
          {sys.emsStatus ?? "–"}
        </p>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Charge now / charge config                                          */
/* ------------------------------------------------------------------ */

function ChargeSection() {
  const cfg = useRead<any>("chargeConfig");
  const w = useWrite();
  const [f, setF] = useState({
    batHighCap: "100",
    gridCharge: false,
    timeChaf1: "00:00",
    timeChae1: "00:00",
    timeChaf2: "00:00",
    timeChae2: "00:00",
  });

  useEffect(() => {
    const d = cfg.data;
    if (!d) return;
    setF({
      batHighCap: String(d.batHighCap ?? 100),
      gridCharge: d.gridCharge === 1,
      timeChaf1: d.timeChaf1 ?? "00:00",
      timeChae1: d.timeChae1 ?? "00:00",
      timeChaf2: d.timeChaf2 ?? "00:00",
      timeChae2: d.timeChae2 ?? "00:00",
    });
  }, [cfg.data]);

  const save = async (override?: Partial<typeof f>) => {
    const v = { ...f, ...override };
    const ok = await w.run("setChargeConfig", {
      ...v,
      gridCharge: v.gridCharge ? 1 : 0,
    });
    if (ok) cfg.reload();
  };

  const slot = (i: 1 | 2) => (
    <div className="flex items-end gap-3">
      <Field label={`Fenster ${i} von`}>
        <TimeInput
          value={f[`timeChaf${i}`]}
          onChange={(v) => setF({ ...f, [`timeChaf${i}`]: v })}
        />
      </Field>
      <Field label="bis">
        <TimeInput
          value={f[`timeChae${i}`]}
          onChange={(v) => setF({ ...f, [`timeChae${i}`]: v })}
        />
      </Field>
    </div>
  );

  return (
    <Section icon={BatteryCharging} title="Batterie aus dem Netz laden" onReload={cfg.reload}>
      <Notice error={cfg.error} />
      <p className="text-sm text-(--color-fg-muted)">
        Das Netz lädt die Batterie in den gewählten Zeitfenstern bis zum Ziel-SOC. 15-Minuten-Raster.
        Laut AlphaESS nur einmal pro Tag änderbar. Gleiche Start- und Endzeit = Fenster aus.
      </p>
      <div className="flex flex-wrap items-end gap-6">
        {slot(1)}
        {slot(2)}
        <Field label="Ziel-SOC (%)">
          <input
            type="number"
            min={10}
            max={100}
            className={cn(inputCls, "w-24")}
            value={f.batHighCap}
            onChange={(e) => setF({ ...f, batHighCap: e.target.value })}
          />
        </Field>
      </div>
      <Toggle
        label="Netzladung aktiv"
        checked={f.gridCharge}
        onChange={(v) => setF({ ...f, gridCharge: v })}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button className={primaryCls} disabled={w.busy} onClick={() => save()}>
          Speichern
        </button>
        <button
          className={btnCls}
          disabled={w.busy}
          onClick={() => save({ gridCharge: false })}
          title="Netzladung ausschalten, Zeiten bleiben"
        >
          Netzladung ausschalten
        </button>
        <Notice error={w.error} ok={w.ok} />
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Discharge config                                                    */
/* ------------------------------------------------------------------ */

function DischargeSection() {
  const cfg = useRead<any>("dischargeConfig");
  const w = useWrite();
  const [f, setF] = useState({
    batUseCap: "10",
    ctrDis: false,
    timeDisf1: "00:00",
    timeDise1: "00:00",
    timeDisf2: "00:00",
    timeDise2: "00:00",
  });

  useEffect(() => {
    const d = cfg.data;
    if (!d) return;
    setF({
      batUseCap: String(d.batUseCap ?? 10),
      ctrDis: d.ctrDis === 1,
      timeDisf1: d.timeDisf1 ?? "00:00",
      timeDise1: d.timeDise1 ?? "00:00",
      timeDisf2: d.timeDisf2 ?? "00:00",
      timeDise2: d.timeDise2 ?? "00:00",
    });
  }, [cfg.data]);

  const save = async () => {
    const ok = await w.run("setDischargeConfig", { ...f, ctrDis: f.ctrDis ? 1 : 0 });
    if (ok) cfg.reload();
  };

  const slot = (i: 1 | 2) => (
    <div className="flex items-end gap-3">
      <Field label={`Fenster ${i} von`}>
        <TimeInput
          value={f[`timeDisf${i}`]}
          onChange={(v) => setF({ ...f, [`timeDisf${i}`]: v })}
        />
      </Field>
      <Field label="bis">
        <TimeInput
          value={f[`timeDise${i}`]}
          onChange={(v) => setF({ ...f, [`timeDise${i}`]: v })}
        />
      </Field>
    </div>
  );

  return (
    <Section icon={Zap} title="Entladung steuern" onReload={cfg.reload}>
      <Notice error={cfg.error} />
      <p className="text-sm text-(--color-fg-muted)">
        Entladezeiten und Entlade-Mindest-SOC. Laut AlphaESS nur einmal pro Tag änderbar.
      </p>
      <div className="flex flex-wrap items-end gap-6">
        {slot(1)}
        {slot(2)}
        <Field label="Entlade-Ende-SOC (%)">
          <input
            type="number"
            min={0}
            max={100}
            className={cn(inputCls, "w-24")}
            value={f.batUseCap}
            onChange={(e) => setF({ ...f, batUseCap: e.target.value })}
          />
        </Field>
      </div>
      <Toggle
        label="Entladesteuerung aktiv"
        checked={f.ctrDis}
        onChange={(v) => setF({ ...f, ctrDis: v })}
      />
      <div className="flex items-center gap-3">
        <button className={primaryCls} disabled={w.busy} onClick={save}>
          Speichern
        </button>
        <Notice error={w.error} ok={w.ok} />
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Periodic schedule                                                   */
/* ------------------------------------------------------------------ */

interface Slot {
  beginTime: string;
  endTime: string;
  chargeLimit: string;
  chargePower: string;
  weeks: number[];
}
const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const emptySlot = (): Slot => ({
  beginTime: "00:00",
  endTime: "06:00",
  chargeLimit: "100",
  chargePower: "",
  weeks: [1, 2, 3, 4, 5, 6, 7],
});

function SlotList({
  title,
  slots,
  setSlots,
  weekly,
  limitLabel,
}: {
  title: string;
  slots: Slot[];
  setSlots: (s: Slot[]) => void;
  weekly: boolean;
  limitLabel: string;
}) {
  const upd = (i: number, patch: Partial<Slot>) =>
    setSlots(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <h3 className="text-lg font-semibold">{title}</h3>
        <button className={btnCls} onClick={() => setSlots([...slots, emptySlot()])}>
          + Zeitfenster
        </button>
      </div>
      {slots.length === 0 && <p className="text-sm text-(--color-fg-muted)">Keine Fenster.</p>}
      {slots.map((s, i) => (
        <div
          key={i}
          className="flex flex-wrap items-end gap-3 rounded-lg border border-(--color-panel-border) p-2"
        >
          <Field label="von">
            <TimeInput value={s.beginTime} onChange={(v) => upd(i, { beginTime: v })} />
          </Field>
          <Field label="bis">
            <TimeInput value={s.endTime} onChange={(v) => upd(i, { endTime: v })} />
          </Field>
          <Field label={limitLabel}>
            <input
              type="number"
              min={10}
              max={100}
              className={cn(inputCls, "w-20")}
              value={s.chargeLimit}
              onChange={(e) => upd(i, { chargeLimit: e.target.value })}
            />
          </Field>
          <Field label="Leistung (W, optional)">
            <input
              type="number"
              min={0}
              className={cn(inputCls, "w-28")}
              value={s.chargePower}
              onChange={(e) => upd(i, { chargePower: e.target.value })}
            />
          </Field>
          {weekly && (
            <div className="flex gap-1">
              {DAYS.map((d, di) => {
                const on = s.weeks.includes(di + 1);
                return (
                  <button
                    key={d}
                    onClick={() =>
                      upd(i, {
                        weeks: on
                          ? s.weeks.filter((x) => x !== di + 1)
                          : [...s.weeks, di + 1].sort(),
                      })
                    }
                    className={cn(
                      "size-9 rounded-md border text-sm font-semibold",
                      on
                        ? "border-transparent bg-(--color-accent) text-black"
                        : "border-(--color-panel-border)",
                    )}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          )}
          <button
            className={cn(btnCls, "ml-auto text-(--color-bad)")}
            onClick={() => setSlots(slots.filter((_, j) => j !== i))}
          >
            Entfernen
          </button>
        </div>
      ))}
    </div>
  );
}

function PeriodicSection() {
  const cfg = useRead<any>("timeCharge");
  const w = useWrite();
  const [cycle, setCycle] = useState(0);
  const [gridCharge, setGridCharge] = useState(false);
  const [ctrDis, setCtrDis] = useState(false);
  const [charge, setCharge] = useState<Slot[]>([]);
  const [discharge, setDischarge] = useState<Slot[]>([]);

  useEffect(() => {
    const d = cfg.data;
    if (!d) return;
    const conv = (list: any[] | null): Slot[] =>
      (list ?? []).map((s) => ({
        beginTime: s.beginTime,
        endTime: s.endTime,
        chargeLimit: String(s.chargeLimit ?? 100),
        chargePower: s.chargePower != null ? String(s.chargePower) : "",
        weeks: s.weeks ?? [1, 2, 3, 4, 5, 6, 7],
      }));
    setCycle(d.executeCycleType ?? 0);
    setGridCharge(d.gridChargeCycle === 1);
    setCtrDis(d.ctrDisCycle === 1);
    setCharge(conv(d.chargeTimeList));
    setDischarge(conv(d.dischargeTimeList));
  }, [cfg.data]);

  const save = async () => {
    const out = (list: Slot[]) =>
      list.map((s) => ({
        beginTime: s.beginTime,
        endTime: s.endTime,
        chargeLimit: Number(s.chargeLimit),
        ...(s.chargePower !== "" ? { chargePower: Number(s.chargePower) } : {}),
        ...(cycle === 1 ? { weeks: s.weeks } : {}),
      }));
    const ok = await w.run("setTimeCharge", {
      executeCycleType: cycle,
      gridChargeCycle: gridCharge ? 1 : 0,
      ctrDisCycle: ctrDis ? 1 : 0,
      chargeTimeList: out(charge),
      dischargeTimeList: out(discharge),
    });
    if (ok) cfg.reload();
  };

  return (
    <Section icon={CalendarClock} title="Periodischer Lade-/Entladeplan" onReload={cfg.reload}>
      <Notice error={cfg.error} />
      <p className="text-sm text-(--color-fg-muted)">
        Bis zu 6 Fenster pro Tag (28 pro Woche), Lade- und Entladefenster dürfen sich nicht überschneiden.
        Das Ziel-SOC bei Laden ist der Abschalt-SOC der Batterie.
      </p>
      <div className="flex flex-wrap items-center gap-6">
        <Field label="Zyklus">
          <select
            className={inputCls}
            value={cycle}
            onChange={(e) => setCycle(Number(e.target.value))}
          >
            <option value={0}>täglich</option>
            <option value={1}>wöchentlich</option>
          </select>
        </Field>
        <Toggle label="Periodisches Laden" checked={gridCharge} onChange={setGridCharge} />
        <Toggle label="Periodisches Entladen" checked={ctrDis} onChange={setCtrDis} />
      </div>
      <SlotList
        title="Ladefenster"
        slots={charge}
        setSlots={setCharge}
        weekly={cycle === 1}
        limitLabel="Ziel-SOC %"
      />
      <SlotList
        title="Entladefenster"
        slots={discharge}
        setSlots={setDischarge}
        weekly={cycle === 1}
        limitLabel="Ende-SOC %"
      />
      <div className="flex items-center gap-3">
        <button className={primaryCls} disabled={w.busy} onClick={save}>
          Plan speichern
        </button>
        <Notice error={w.error} ok={w.ok} />
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* EV charger                                                          */
/* ------------------------------------------------------------------ */

const EV_STATUS: Record<number, string> = {
  1: "Verfügbar (nicht angesteckt)",
  2: "Angesteckt, nicht aktiviert",
  3: "Lädt",
  4: "Pause (Wallbox, keine Leistung verfügbar)",
  5: "Pause (Fahrzeug)",
  6: "Ladevorgang beendet",
  9: "Störung",
};

function EvSection() {
  const list = useRead<any[]>("evConfigList");
  const cur = useRead<any>("evCurrent");
  const [sel, setSel] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [amps, setAmps] = useState("");
  const w = useWrite();
  const wc = useWrite();

  useEffect(() => {
    if (!sel && list.data?.length) setSel(list.data[0].evchargerSn);
  }, [list.data, sel]);
  useEffect(() => {
    if (cur.data?.currentsetting != null) setAmps(String(cur.data.currentsetting));
  }, [cur.data]);

  const loadStatus = useCallback(async () => {
    if (!sel) return;
    const r = await api("evStatus", { query: { evchargerSn: sel } });
    if (!r.ok) return setStatus(r.message ?? "Fehler");
    const code = Array.isArray(r.data) ? r.data[0]?.evchargerStatus : r.data?.evchargerStatus;
    setStatus(EV_STATUS[code] ?? `Status ${code}`);
  }, [sel]);
  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const control = async (mode: 0 | 1) => {
    if (await w.run("evControl", { evchargerSn: sel, controlMode: mode }, mode ? "Laden gestartet" : "Laden gestoppt")) {
      setTimeout(loadStatus, 3000);
    }
  };

  return (
    <Section
      icon={Plug}
      title="Wallbox"
      onReload={() => {
        list.reload();
        cur.reload();
        loadStatus();
      }}
    >
      <Notice error={list.error ?? cur.error} />
      {list.data && list.data.length === 0 && (
        <p className="text-(--color-fg-muted)">Keine Wallbox am System gefunden.</p>
      )}
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Wallbox">
          <select className={inputCls} value={sel} onChange={(e) => setSel(e.target.value)}>
            {(list.data ?? []).map((e) => (
              <option key={e.evchargerSn} value={e.evchargerSn}>
                {e.evchargerSn} {e.evchargerModel ? `(${e.evchargerModel})` : ""}
              </option>
            ))}
          </select>
        </Field>
        <div className="pb-1 text-lg">
          Status: <b>{status ?? "–"}</b>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className={primaryCls} disabled={w.busy || !sel} onClick={() => control(1)}>
          Laden starten
        </button>
        <button className={btnCls} disabled={w.busy || !sel} onClick={() => control(0)}>
          Laden stoppen
        </button>
        <Notice error={w.error} ok={w.ok} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Hausstrom-Limit (A)">
          <input
            type="number"
            min={0}
            className={cn(inputCls, "w-28")}
            value={amps}
            onChange={(e) => setAmps(e.target.value)}
          />
        </Field>
        <button
          className={btnCls}
          disabled={wc.busy || amps === ""}
          onClick={() => wc.run("setEvCurrent", { currentsetting: Number(amps) })}
        >
          Setzen
        </button>
        <Notice error={wc.error} ok={wc.ok} />
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* History: day power curve + day energy                               */
/* ------------------------------------------------------------------ */

function DayChart({ rows }: { rows: any[] }) {
  const W = 800;
  const H = 180;
  const series = useMemo(
    () => [
      { key: "ppv", label: "PV", color: "var(--color-warn)" },
      { key: "load", label: "Verbrauch", color: "var(--color-accent)" },
      { key: "feedIn", label: "Einspeisung", color: "var(--color-good)" },
    ],
    [],
  );
  const t = (r: any) => dayjs(r.uploadTime).diff(dayjs(r.uploadTime).startOf("day"), "minute");
  const max = Math.max(500, ...rows.flatMap((r) => series.map((s) => Number(r[s.key]) || 0)));
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg border border-(--color-panel-border)">
        {series.map((s) => (
          <polyline
            key={s.key}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            points={rows
              .map((r) => `${(t(r) / 1440) * W},${H - ((Number(r[s.key]) || 0) / max) * (H - 8) - 4}`)
              .join(" ")}
          />
        ))}
      </svg>
      <div className="mt-1 flex gap-4 text-sm text-(--color-fg-muted)">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1">
            <span className="inline-block h-1 w-4" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
        <span className="ml-auto">0–24 Uhr · max {n(max)} W</span>
      </div>
    </div>
  );
}

function HistorySection() {
  const [date, setDate] = useState(() => dayjs().format("YYYY-MM-DD"));
  const power = useRead<any[]>("dayPower", { queryDate: date });
  const energy = useRead<any>("dayEnergy", { queryDate: date });
  const e = energy.data;
  return (
    <Section
      icon={ChartLine}
      title="Verlauf"
      onReload={() => {
        power.reload();
        energy.reload();
      }}
    >
      <div className="flex items-end gap-3">
        <Field label="Datum">
          <input
            type="date"
            className={inputCls}
            value={date}
            max={dayjs().format("YYYY-MM-DD")}
            onChange={(ev) => ev.target.value && setDate(ev.target.value)}
          />
        </Field>
      </div>
      <Notice error={power.error ?? energy.error} />
      {e && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
          <Stat label="PV" value={n(e.epv, 1)} unit="kWh" />
          <Stat label="Batt. geladen" value={n(e.eCharge, 1)} unit="kWh" />
          <Stat label="Batt. entladen" value={n(e.eDischarge, 1)} unit="kWh" />
          <Stat label="Netz → Batterie" value={n(e.eGridCharge, 1)} unit="kWh" />
          <Stat label="Bezogen" value={n(e.eInput, 1)} unit="kWh" />
          <Stat label="Verkauft" value={n(e.eOutput, 1)} unit="kWh" />
          <Stat label="Wallbox" value={n(e.eChargingPile, 1)} unit="kWh" />
        </div>
      )}
      {power.data && power.data.length > 0 ? (
        <DayChart rows={power.data} />
      ) : (
        !power.loading && <p className="text-(--color-fg-muted)">Keine Leistungsdaten.</p>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

function TokenField() {
  const [token, setToken] = useState("");
  useEffect(() => setToken(localStorage.getItem(TOKEN_KEY) ?? ""), []);
  return (
    <input
      type="password"
      placeholder="Steuer-Token (falls gesetzt)"
      className={cn(inputCls, "w-56")}
      value={token}
      onChange={(e) => {
        setToken(e.target.value);
        localStorage.setItem(TOKEN_KEY, e.target.value);
      }}
    />
  );
}

export default function AlphaessPage() {
  return (
    // Global CSS locks html/body to overflow:hidden (dashboard kiosk), so this
    // page scrolls inside its own container.
    <div className="h-screen w-screen overflow-y-auto p-3">
      <div className="mx-auto flex max-w-6xl flex-col gap-3">
        <div className="flex items-center gap-4">
          <h1 className="flex-1 text-3xl font-bold">AlphaESS Steuerung</h1>
          <TokenField />
          <Link href="/" className={btnCls}>
            ← Dashboard
          </Link>
        </div>
        <LiveSection />
        <ChargeSection />
        <DischargeSection />
        <PeriodicSection />
        <EvSection />
        <HistorySection />
      </div>
    </div>
  );
}
