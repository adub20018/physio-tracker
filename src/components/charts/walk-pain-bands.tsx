// Draws one walk's bar as consecutive coloured bands, shared by both walking
// tolerance charts.
//
// A single segment painted with the walk's peak would claim the worst pain
// applied from the moment pain started. A walk that crept 1 -> 2 -> 3 is three
// bands, each starting where that reading was taken.
import type { PainBand } from "@/domain/walks";
import { painSeverity, type PainSeverity } from "@/domain/constants";

// Reuses the app-wide severity palette, so a red band here means the same
// thing as a red cell on the calendar.
export const SEVERITY_COLOR: Record<PainSeverity, string> = {
  none: "var(--pain-none)",
  mild: "var(--pain-mild)",
  elevated: "var(--pain-elevated)",
  flare: "var(--pain-flare)",
};

// Recharts hands a custom bar shape its geometry and row; typed narrowly
// because only these are needed.
export type BarShapeProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
};

export function PainBandRects({
  x,
  y,
  width,
  height,
  durationMinutes,
  bands,
  flareThreshold,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  durationMinutes: number;
  bands: PainBand[];
  flareThreshold: number;
}) {
  if (durationMinutes <= 0 || height <= 0) return null;
  const pxPerMinute = height / durationMinutes;

  return (
    <>
      {bands.map((band) => {
        const bandHeight = (band.toMinute - band.fromMinute) * pxPerMinute;
        if (bandHeight <= 0) return null;
        return (
          <rect
            key={band.fromMinute}
            x={x}
            // SVG y grows downward, so the bar's bottom edge is minute zero.
            y={y + height - band.toMinute * pxPerMinute}
            width={width}
            height={bandHeight}
            fill={SEVERITY_COLOR[painSeverity(band.pain, flareThreshold)]}
            fillOpacity={band.pain > 0 ? 0.85 : 0.75}
          />
        );
      })}
    </>
  );
}
