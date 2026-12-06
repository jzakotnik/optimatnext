import type { NextApiRequest, NextApiResponse } from "next";
import {
  ACTIONS,
  alphaessRequest,
  getConfig,
  ValidationError,
} from "@/lib/alphaess";

/**
 * Single gateway to the AlphaESS Open API for the control page.
 * The browser never sees appId/appSecret; only whitelisted actions are
 * forwarded and write payloads are validated first.
 *
 *   GET  /api/alphaess?action=lastPower
 *   POST /api/alphaess?action=setChargeConfig   (JSON body)
 *
 * Optional: set ALPHAESS_CONTROL_TOKEN to require an `x-control-token`
 * header on write actions.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader("Cache-Control", "no-store");
  const name = String(req.query.action ?? "");
  const action = ACTIONS[name];
  if (!action) return res.status(404).json({ error: `Unbekannte Aktion: ${name}` });
  if (req.method !== action.method) {
    res.setHeader("Allow", action.method);
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = process.env.ALPHAESS_CONTROL_TOKEN;
  if (action.method === "POST" && token && req.headers["x-control-token"] !== token) {
    return res.status(401).json({ error: "Steuer-Token fehlt oder ist falsch" });
  }

  try {
    const { systemSn } = getConfig();
    const input = (action.method === "GET" ? req.query : req.body ?? {}) as Record<
      string,
      unknown
    >;
    const params = action.build(input, systemSn);
    const upstream = await alphaessRequest(action.method, action.path, params);
    // AlphaESS signals success with code 200 in the body, even on HTTP 200.
    const ok = upstream.code === 200;
    return res.status(ok ? 200 : 502).json({
      ok,
      code: upstream.code,
      message: upstream.msg ?? upstream.info ?? null,
      data: upstream.data ?? null,
    });
  } catch (error) {
    if (error instanceof ValidationError) {
      return res.status(400).json({ ok: false, message: error.message });
    }
    const message = error instanceof Error ? error.message : "Unbekannter Fehler";
    return res.status(500).json({ ok: false, message });
  }
}
