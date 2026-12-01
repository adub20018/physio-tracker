// Draws one walk's bar as consecutive coloured bands, shared by both walking
// tolerance charts.
//
// A single segment painted with the walk's peak would claim the worst pain
// applied from the moment pain started. A walk that crept 1 -> 2 -> 3 is three
// bands, each starting where that reading was taken.
import type { PainBand } from "@/domain/walks";
import { painBandColor } from "./pain-ramp";

export { SEVERITY_COLOR } from "./pain-ramp";

// Recharts hands a custom bar shape its geometry and row; typed narrowly
// because only these are needed.
export type BarShapeProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
};

// One opacity for every band: the colour already carries the level, and two
// different opacities meeting made the join between bands more obvious.
const BAND_OPACITY = 0.85;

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

  // SVG y grows downward, so the bar's bottom edge is minute zero. Edges are
  // rounded to whole pixels: adjacent bands are already exactly flush in
  // maths, but antialiasing a fractional edge twice leaves a pale seam between
  // them. Integer edges share a pixel boundary and composite cleanly.
  const edgeFor = (minute: number) =>
    Math.round(y + height - (minute / durationMinutes) * height);

  return (
    <>
      {bands.map((band) => {
        const top = edgeFor(band.toMinute);
        const bandHeight = edgeFor(band.fromMinute) - top;
        if (bandHeight <= 0) return null;
        return (
          <rect
            key={band.fromMinute}
            x={x}
            y={top}
            width={width}
            height={bandHeight}
            fill={painBandColor(band.pain, flareThreshold)}
            fillOpacity={BAND_OPACITY}
          />
        );
      })}
    </>
  );
}
