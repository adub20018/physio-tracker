// Parsing and formatting for walk durations. Kept free of React and PrimeReact
// so it can be unit-tested directly — the UI field that uses it cannot be.
//
// Stopwatch convention, because that is what a walk is timed with:
//   "6:13"      → 6 minutes 13 seconds
//   "1:30:00"   → 1 hour 30 minutes
//   "6.2" / "6" → decimal minutes
// Two parts are always m:ss, never h:mm — otherwise "1:30" is ambiguous, and
// reading it as 1h30 would turn every ordinary walk into a marathon.
// Three parts disambiguate the hour case explicitly.
//
// Durations are typed as text rather than entered in a number input because a
// number input can't take a colon, and on a phone its numeric keypad hides the
// decimal point too.
const HOURS_PATTERN = /^\d{1,2}:[0-5]\d:[0-5]\d$/;
const MINUTES_PATTERN = /^\d{1,3}:[0-5]\d$/;
const DECIMAL_PATTERN = /^\d{1,4}(?:\.\d{1,2})?$/;

// Decimal minutes, or null when blank or unparseable — the caller decides
// which of those two is an error in its context.
export function parseDurationMinutes(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;

  if (HOURS_PATTERN.test(trimmed)) {
    const [hours, minutes, seconds] = trimmed.split(":").map(Number);
    return hours * 60 + minutes + seconds / 60;
  }
  if (MINUTES_PATTERN.test(trimmed)) {
    const [minutes, seconds] = trimmed.split(":").map(Number);
    return minutes + seconds / 60;
  }
  if (DECIMAL_PATTERN.test(trimmed)) return Number(trimmed);
  return null;
}

// Back to the same notation it was typed in: "6:13" under an hour, "1:30:00"
// at or past one, so a long walk never reads as "90:00".
export function formatDurationMinutes(minutes: number | null): string {
  if (minutes == null) return "";
  const totalSeconds = Math.round(minutes * 60);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
