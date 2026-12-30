import { Wifi } from "lucide-react";
import Panel from "./Panel";
import { formatDateTime } from "@/lib/date";
import type { CacheEntry } from "@/lib/cache/types";
import type { UnifiData } from "@/lib/sources/unifi";

export default function NetworkPanel({
  entry,
}: {
  entry?: CacheEntry<UnifiData>;
}) {
  const d = entry?.data;
  if (!d) {
    return (
      <Panel
        icon={Wifi}
        title="Netzwerk"
        stale={entry?.stale}
        className="min-w-0 overflow-hidden lg:flex-1"
      >
        <p className="text-2xl text-(--color-fg-muted)">Keine Daten</p>
        {entry?.error && (
          <p className="mt-1 line-clamp-3 text-lg text-(--color-bad)">
            {entry.error}
          </p>
        )}
      </Panel>
    );
  }

  const unknownNow = d.unknownClients.length;
  const poorNow = d.poorActive.length;
  const ok = unknownNow === 0 && poorNow === 0;

  return (
    <Panel
      icon={Wifi}
      title={`Netzwerk · ${d.clientsOnline} Geräte`}
      stale={entry?.stale}
      className="min-w-0 overflow-hidden lg:flex-1"
    >
      <ul className="space-y-1 text-2xl font-semibold leading-snug">
        <li
          className={
            ok ? "text-(--color-good)" : poorNow ? "text-(--color-warn)" : ""
          }
        >
          {ok
            ? "Alles in Ordnung"
            : poorNow
              ? `${poorNow} Gerät(e) mit schwachem WLAN`
              : "Neue unbekannte Geräte"}
        </li>
        {d.unknownClients.length === 0 && (
          <li className="break-words lg:truncate text-(--color-good)">
            Keine unbekannten Geräte
          </li>
        )}
        {d.unknownClients.map((u) => (
          <li key={u.mac} className="text-(--color-bad)">
            <div className="break-words lg:truncate">
              {formatDateTime(new Date(u.firstSeen).toISOString())} Neu: {u.name}
            </div>
            {/* Own line, so a long name can't truncate it. Without a hostname the name is the MAC. */}
            {u.name !== u.mac && (
              <div className="font-mono text-lg leading-tight">{u.mac}</div>
            )}
          </li>
        ))}
        {d.poorSignals.map((p) => (
          <li
            key={`${p.mac}-${p.at}`}
            className="break-words lg:truncate text-(--color-fg-muted)"
          >
            {formatDateTime(new Date(p.at).toISOString())} {p.name} {p.signal} dBm
          </li>
        ))}
      </ul>
    </Panel>
  );
}
