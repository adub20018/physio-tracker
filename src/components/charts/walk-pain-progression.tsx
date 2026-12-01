// One walk's pain readings in order, for a tooltip: "1/10 at 5:30 → 2/10 at
// 6:15". A single peak says how bad it got but not how it got there — whether
// the pain arrived at once or climbed, and whether it eased again.
import { painProgression, type PainBand } from "@/domain/walks";
import { formatDurationMinutes } from "@/lib/duration";
import { painBandColor } from "./pain-ramp";

export function WalkPainProgression({
  bands,
  flareThreshold,
}: {
  bands: PainBand[];
  flareThreshold: number;
}) {
  const readings = painProgression(bands);
  if (readings.length === 0) {
    return <div style={{ color: "var(--muted)" }}>No pain the whole way</div>;
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: "0.3rem" }}>
      {readings.map((reading, i) => (
        // nowrap so a narrow tooltip breaks between readings, never inside one.
        <span key={i} style={{ whiteSpace: "nowrap" }}>
          {i > 0 && <span style={{ color: "var(--faint)" }}>→ </span>}
          {/* Same colour the bar paints this level, so the list and the bar
              read as one thing. */}
          <span style={{ color: painBandColor(reading.pain, flareThreshold) }}>
            {reading.pain}/10
          </span>{" "}
          at {formatDurationMinutes(reading.atMinute)}
        </span>
      ))}
    </div>
  );
}
