// A continuous colour ramp for pain, for charts that draw a level directly.
//
// domain/constants' painSeverity sorts pain into four buckets, which is right
// where a colour has to mean a category — the calendar, the weekly table, a
// stat tile. But it makes 1 and 1.5 identical, and on a walk's bar those are
// different readings. Mixing between the same four anchor colours keeps the
// palette's meaning (green calm, red flare) while giving half-steps their own
// shade. The buckets are deliberately left alone so a colour doesn't change
// meaning elsewhere in the app.
import type { PainSeverity } from "@/domain/constants";

export const SEVERITY_COLOR: Record<PainSeverity, string> = {
  none: "var(--pain-none)",
  mild: "var(--pain-mild)",
  elevated: "var(--pain-elevated)",
  flare: "var(--pain-flare)",
};

type Stop = { at: number; color: string };

// Anchored on the severity palette, with the top stop following the user's own
// flare threshold. Floored at 2.5 so the stops stay in order if the threshold
// is set at or below the "elevated" anchor.
function rampStops(flareThreshold: number): Stop[] {
  return [
    { at: 0, color: SEVERITY_COLOR.none },
    { at: 1, color: SEVERITY_COLOR.mild },
    { at: 2, color: SEVERITY_COLOR.elevated },
    { at: Math.max(flareThreshold, 2.5), color: SEVERITY_COLOR.flare },
  ];
}

// A CSS colour for one pain reading. Values between stops are mixed, so 1.5
// sits halfway between mild and elevated; anything at or past the flare stop
// is full flare.
export function painBandColor(pain: number, flareThreshold: number): string {
  const stops = rampStops(flareThreshold);
  const top = stops[stops.length - 1];
  if (pain <= 0) return stops[0].color;
  if (pain >= top.at) return top.color;

  for (let i = 1; i < stops.length; i++) {
    const lower = stops[i - 1];
    const upper = stops[i];
    if (pain > upper.at) continue;

    const ratio = (pain - lower.at) / (upper.at - lower.at);
    if (ratio <= 0) return lower.color;
    if (ratio >= 1) return upper.color;
    // color-mix keeps this in CSS, so the ramp follows the theme's variables
    // rather than freezing today's hex values.
    const upperShare = Math.round(ratio * 100);
    return `color-mix(in srgb, ${upper.color} ${upperShare}%, ${lower.color})`;
  }
  return top.color;
}
