import crypto from "crypto";
import dayjs from "dayjs";

/**
 * Thin signed client for the AlphaESS Open API (server-side only).
 * Every call is signed with sha512(appId + appSecret + unixSeconds).
 */

export interface AlphaessConfig {
  appId: string;
  appSecret: string;
  systemSn: string;
  baseUrl: string;
}

export function getConfig(): AlphaessConfig {
  const appId = process.env.ALPHAESS_APPID;
  const appSecret = process.env.ALPHAESS_APPSECRET;
  const systemSn = process.env.ALPHAESS_SYSTEMSN;
  if (!appId || !appSecret || !systemSn) {
    throw new Error(
      "AlphaESS env vars not configured (ALPHAESS_APPID, ALPHAESS_APPSECRET, ALPHAESS_SYSTEMSN)",
    );
  }
  // ALPHAESS_URL points at one endpoint (getLastPowerData); derive the API root from it.
  const baseUrl =
    process.env.ALPHAESS_BASE_URL ??
    (process.env.ALPHAESS_URL
      ? new URL(process.env.ALPHAESS_URL).origin
      : "https://openapi.alphaess.com");
  return { appId, appSecret, systemSn, baseUrl: baseUrl.replace(/\/$/, "") };
}

export interface AlphaessResponse {
  code: number;
  msg?: string;
  info?: string;
  data: unknown;
}

export async function alphaessRequest(
  method: "GET" | "POST",
  path: string,
  params: Record<string, unknown> = {},
): Promise<AlphaessResponse> {
  const cfg = getConfig();
  const timestamp = dayjs().unix().toString();
  const sign = crypto
    .createHash("sha512")
    .update(cfg.appId + cfg.appSecret + timestamp)
    .digest("hex");

  let url = `${cfg.baseUrl}/api/${path}`;
  const init: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      appId: cfg.appId,
      timeStamp: timestamp,
      sign,
    },
  };
  if (method === "GET") {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) qs.set(k, String(v));
    url += `?${qs}`;
  } else {
    init.body = JSON.stringify(params);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const text = await response.text();
    let parsed: AlphaessResponse;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(
        `AlphaESS returned non-JSON (HTTP ${response.status}): ${text.slice(0, 300)}`,
      );
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- validation helpers ----------

const TIME_RE = /^([01]\d|2[0-3]):(00|15|30|45)$/;
const TIME_LIST_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ValidationError extends Error {}

function str(v: unknown, name: string): string {
  if (typeof v !== "string" || !v) throw new ValidationError(`${name} fehlt`);
  return v;
}
function int(v: unknown, name: string, min: number, max: number): number {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) {
    throw new ValidationError(`${name} muss eine ganze Zahl ${min}–${max} sein`);
  }
  return n;
}
function num(v: unknown, name: string, min: number, max: number): number {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) {
    throw new ValidationError(`${name} muss eine Zahl ${min}–${max} sein`);
  }
  return n;
}
function time15(v: unknown, name: string): string {
  if (typeof v !== "string" || !TIME_RE.test(v)) {
    throw new ValidationError(`${name}: Format HH:mm im 15-Minuten-Raster (00:00–23:45)`);
  }
  return v;
}
function date(v: unknown, name: string): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    throw new ValidationError(`${name}: Format yyyy-MM-dd`);
  }
  return v;
}
function minutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

type Body = Record<string, unknown>;

function sanitizeSlots(list: unknown, name: string, weekly: boolean) {
  if (!Array.isArray(list)) throw new ValidationError(`${name} muss eine Liste sein`);
  if (list.length > (weekly ? 28 : 6)) {
    throw new ValidationError(`${name}: max. ${weekly ? 28 : 6} Zeitfenster`);
  }
  return list.map((raw, i) => {
    const s = (raw ?? {}) as Body;
    const beginTime = String(s.beginTime ?? "");
    const endTime = String(s.endTime ?? "");
    if (!TIME_LIST_RE.test(beginTime) || !TIME_LIST_RE.test(endTime)) {
      throw new ValidationError(`${name}[${i}]: Zeit im Format HH:mm`);
    }
    const out: Body = {
      beginTime,
      endTime,
      chargeLimit: num(s.chargeLimit, `${name}[${i}].chargeLimit`, 10, 100),
    };
    if (s.chargePower !== undefined && s.chargePower !== "") {
      out.chargePower = int(s.chargePower, `${name}[${i}].chargePower`, 0, 1_000_000);
    }
    if (weekly) {
      if (!Array.isArray(s.weeks) || s.weeks.length === 0) {
        throw new ValidationError(`${name}[${i}]: Wochentage fehlen`);
      }
      out.weeks = s.weeks.map((w) => int(w, `${name}[${i}].weeks`, 1, 7));
    }
    return out;
  });
}

/** Overlap check between charge and discharge windows (same day only). */
function assertNoOverlap(
  charge: { beginTime: string; endTime: string; weeks?: number[] }[],
  discharge: { beginTime: string; endTime: string; weeks?: number[] }[],
) {
  for (const c of charge) {
    for (const d of discharge) {
      const shareDay =
        !c.weeks || !d.weeks || c.weeks.some((w) => d.weeks!.includes(w));
      if (!shareDay) continue;
      if (
        minutes(c.beginTime) < minutes(d.endTime) &&
        minutes(d.beginTime) < minutes(c.endTime)
      ) {
        throw new ValidationError(
          `Lade- (${c.beginTime}–${c.endTime}) und Entladefenster (${d.beginTime}–${d.endTime}) überschneiden sich`,
        );
      }
    }
  }
}

// ---------- action table ----------

export interface Action {
  method: "GET" | "POST";
  path: string;
  /** Builds the validated upstream params from the client body/query. */
  build: (input: Body, sysSn: string) => Body;
}

const sn = (_: Body, sysSn: string): Body => ({ sysSn });

export const ACTIONS: Record<string, Action> = {
  // ---- read ----
  essList: { method: "GET", path: "getEssList", build: () => ({}) },
  lastPower: { method: "GET", path: "getLastPowerData", build: sn },
  summary: { method: "GET", path: "getSumDataForCustomer", build: sn },
  dayPower: {
    method: "GET",
    path: "getOneDayPowerBySn",
    build: (i, sysSn) => ({ sysSn, queryDate: date(i.queryDate, "queryDate") }),
  },
  dayEnergy: {
    method: "GET",
    path: "getOneDateEnergyBySn",
    build: (i, sysSn) => ({ sysSn, queryDate: date(i.queryDate, "queryDate") }),
  },
  chargeConfig: { method: "GET", path: "getChargeConfigInfo", build: sn },
  dischargeConfig: { method: "GET", path: "getDisChargeConfigInfo", build: sn },
  timeCharge: { method: "GET", path: "getTimeChargeBySn", build: sn },
  evConfigList: { method: "GET", path: "getEvChargerConfigList", build: sn },
  evStatus: {
    method: "GET",
    path: "getEvChargerStatusBySn",
    build: (i, sysSn) => ({ sysSn, evchargerSn: str(i.evchargerSn, "evchargerSn") }),
  },
  evCurrent: { method: "GET", path: "getEvChargerCurrentsBySn", build: sn },

  // ---- write ----
  setChargeConfig: {
    method: "POST",
    path: "updateChargeConfigInfo",
    build: (i, sysSn) => {
      const c = {
        sysSn,
        batHighCap: num(i.batHighCap, "batHighCap", 10, 100),
        gridCharge: int(i.gridCharge, "gridCharge", 0, 1),
        timeChaf1: time15(i.timeChaf1, "timeChaf1"),
        timeChae1: time15(i.timeChae1, "timeChae1"),
        timeChaf2: time15(i.timeChaf2, "timeChaf2"),
        timeChae2: time15(i.timeChae2, "timeChae2"),
      };
      return c;
    },
  },
  setDischargeConfig: {
    method: "POST",
    path: "updateDisChargeConfigInfo",
    build: (i, sysSn) => ({
      sysSn,
      batUseCap: num(i.batUseCap, "batUseCap", 0, 100),
      ctrDis: int(i.ctrDis, "ctrDis", 0, 1),
      timeDisf1: time15(i.timeDisf1, "timeDisf1"),
      timeDise1: time15(i.timeDise1, "timeDise1"),
      timeDisf2: time15(i.timeDisf2, "timeDisf2"),
      timeDise2: time15(i.timeDise2, "timeDise2"),
    }),
  },
  setTimeCharge: {
    method: "POST",
    path: "setTimeChargeBySn",
    build: (i, sysSn) => {
      const executeCycleType = int(i.executeCycleType, "executeCycleType", 0, 1);
      const weekly = executeCycleType === 1;
      const chargeTimeList = sanitizeSlots(i.chargeTimeList ?? [], "chargeTimeList", weekly);
      const dischargeTimeList = sanitizeSlots(i.dischargeTimeList ?? [], "dischargeTimeList", weekly);
      assertNoOverlap(
        chargeTimeList as never,
        dischargeTimeList as never,
      );
      return {
        sysSn,
        executeCycleType,
        gridChargeCycle: int(i.gridChargeCycle ?? 0, "gridChargeCycle", 0, 1),
        ctrDisCycle: int(i.ctrDisCycle ?? 0, "ctrDisCycle", 0, 1),
        chargeTimeList,
        dischargeTimeList,
      };
    },
  },
  evControl: {
    method: "POST",
    path: "remoteControlEvCharger",
    build: (i, sysSn) => ({
      sysSn,
      evchargerSn: str(i.evchargerSn, "evchargerSn"),
      controlMode: int(i.controlMode, "controlMode", 0, 1),
    }),
  },
  setEvCurrent: {
    method: "POST",
    path: "setEvChargerCurrentsBySn",
    build: (i, sysSn) => ({
      sysSn,
      currentsetting: num(i.currentsetting, "currentsetting", 0, 100),
    }),
  },
};
