// Parsing and formatting for walk durations. Kept free of React and PrimeReact
// so it can be unit-tested directly — the UI field that uses it cannot be.
//
// "6:13" (minutes:seconds) or plain decimal minutes ("6.2", "6"). A number
// input can't take a colon, and on a phone its numeric keypad hides the decimal
// point, which is why durations are typed as text and parsed here.
const DURATION_PATTERN = /^(?:\d{1,3}:[0-5]\d|\d{1,3}(?:\.\d{1,2})?)$/;

// Decimal minutes, or null when blank or unparseable — the caller decides
// which of those two is an error in its context.
export function parseDurationMinutes(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "" || !DURATION_PATTERN.test(trimmed)) return null;
  if (trimmed.includes(":")) {
    const [minutes, seconds] = trimmed.split(":").map(Number);
    return minutes + seconds / 60;
  }
  return Number(trimmed);
}

// Decimal minutes back to "6:13", for editing a walk that was already saved.
export function formatDurationMinutes(minutes: number | null): string {
  if (minutes == null) return "";
  const totalSeconds = Math.round(minutes * 60);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
