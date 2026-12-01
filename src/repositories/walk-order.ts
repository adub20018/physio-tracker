// How a day's walks are ordered. Split out of the Drizzle repository so it can
// be unit-tested: that file instantiates the database client on import.
import type { Walk } from "@/db/schema";

// Enough of a walk to order it. Narrow so tests don't have to build a row.
type Orderable = Pick<Walk, "startTime" | "sortOrder">;

// Time of day first, so the morning walk is always walk 1. An untimed walk has
// no place on that clock, so it falls to the end on its entered position —
// which is also the only stable order available, since every save rewrites the
// rows and Postgres returns them unordered.
export function byTimeOfDay(a: Orderable, b: Orderable): number {
  if (a.startTime !== b.startTime) {
    if (a.startTime == null) return 1;
    if (b.startTime == null) return -1;
    return a.startTime < b.startTime ? -1 : 1;
  }
  return a.sortOrder - b.sortOrder;
}
