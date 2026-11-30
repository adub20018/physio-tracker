// Display formatters shared across pages and widgets (history, flare review). Pure
// presentation helpers — no data access, no business rules.
import type { DailyLogWithExercises } from "@/repositories";
import { formatDurationMinutes } from "./duration";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Weekday abbreviation for an ISO date, computed without timezone drift.
export function weekdayOf(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}

// "Wed, Jul 22, 2026" — date label shown read-only on each /log section
// page and the review page; the date is only editable from the overview.
export function shortDateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// "Standing ankle raise 3×20s + 1×30s @25–35%" — one line per exercise name,
// set groups joined, intensity range appended when recorded.
export function summarizeExercises(log: Pick<DailyLogWithExercises, "exercises">): string {
  const byName = new Map<string, typeof log.exercises>();
  for (const ex of log.exercises) {
    const list = byName.get(ex.exerciseName) ?? [];
    list.push(ex);
    byName.set(ex.exerciseName, list);
  }

  const lines: string[] = [];
  for (const [name, entries] of byName) {
    const unitSuffix = (e: (typeof entries)[number]) => (e.unit === "seconds" ? "s" : " reps");
    const sets = entries.map((e) => `${e.sets}×${e.durationOrReps}${unitSuffix(e)}`).join(" + ");
    const { intensityMin: min, intensityMax: max } = entries[0];
    const intensity = min != null ? (min === max ? ` @${min}%` : ` @${min}–${max}%`) : "";
    lines.push(`${name} ${sets}${intensity}`);
  }
  return lines.join("; ");
}

// One line per walk: duration, steps, and each pain reading as "level@minute".
// Used by the CSV export so walks leave the app with the rest of the day.
export function summarizeWalks(log: Pick<DailyLogWithExercises, "walks">): string {
  return log.walks
    .map((walk) => {
      const parts = [formatDurationMinutes(walk.durationMinutes)];
      if (walk.steps != null) parts.push(`${walk.steps} steps`);
      if (walk.stepsBefore != null) parts.push(`after ${walk.stepsBefore} steps`);
      if (walk.startTime) parts.push(`at ${walk.startTime}`);
      if (walk.physioTiming === "before") parts.push("pre-physio");
      if (walk.physioTiming === "after") {
        parts.push(
          walk.hoursSincePhysio != null
            ? `${walk.hoursSincePhysio}h after physio`
            : "post-physio",
        );
      }
      if (walk.painAfter != null) parts.push(`${walk.painAfter} after`);
      if (walk.painDurationMinutes != null) {
        parts.push(`pain lasted ${walk.painDurationMinutes}min`);
      }
      parts.push(
        walk.painPoints.length > 0
          ? walk.painPoints
              .map((p) => `${p.pain}@${formatDurationMinutes(p.minuteMark)}`)
              .join(" ")
          : "no pain",
      );
      return parts.join(", ");
    })
    .join("; ");
}
