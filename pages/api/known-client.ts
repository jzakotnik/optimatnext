import type { NextApiRequest, NextApiResponse } from "next";
import { addKnownClient } from "@/lib/sources/unifi";

/**
 * Adds a device MAC to unifi.config.json (knownClients). Intentionally
 * unauthenticated — this dashboard is only meant for the local network.
 * Body: { "mac": "aa:bb:cc:dd:ee:ff", "name": "optional label" }
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { mac, name } = (req.body ?? {}) as { mac?: unknown; name?: unknown };
  if (typeof mac !== "string") {
    return res.status(400).json({ error: "Expected JSON body with a 'mac' string" });
  }

  try {
    const result = await addKnownClient(
      mac,
      typeof name === "string" ? name.slice(0, 100) : undefined,
    );
    return res.status(result.added ? 201 : 200).json({ ok: true, ...result });
  } catch (error) {
    const message = (error as Error).message;
    const status = message === "Invalid MAC address" ? 400 : 500;
    return res.status(status).json({ error: message });
  }
}
