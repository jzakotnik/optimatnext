import { CalendarDays } from "lucide-react";
import Panel from "./Panel";
import { formatDateTime, formatDay } from "@/lib/date";
import type { CacheEntry } from "@/lib/cache/types";
import type { CalendarEvent } from "@/lib/sources/calendar";

export default function CalendarPanel({
  entry,
}: {
  entry?: CacheEntry<CalendarEvent[]>;
}) {
  const events = entry?.data ?? [];
  return (
    <Panel
      icon={CalendarDays}
      title="Kalender"
      stale={entry?.stale}
      className="lg:w-[55%] lg:shrink-0"
    >
      {events.length === 0 ? (
        <p className="text-2xl text-(--color-fg-muted)">Keine Termine</p>
      ) : (
        <ul className="space-y-1.5">
          {events.slice(0, 6).map((e, i) => (
            <li key={i} className="text-2xl font-semibold leading-snug break-words lg:truncate">
              {e.dateTime
                ? formatDateTime(e.dateTime)
                : e.date
                  ? formatDay(e.date)
                  : "–"}
              {", "}
              {e.summary}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
