// Walking tolerance: how long a walk lasted before pain started. For a tendon
// that tolerates short bursts but not sustained load, that number tracks
// progress in a way a daily step count cannot — 4,000 steps in ten trips
// around the house is a different thing from one ten-minute walk.
import type { PairedPoint } from "./correlation";
import type { DomainDay, DomainWalk } from "./types";

// A reading of 0 is "I checked and it didn't hurt", not pain.
const PAIN_THRESHOLD = 0;

export type WalkTolerance = {
  // Minutes before pain started, or the whole walk when it never did.
  minutes: number;
  // True when no pain was recorded. The limit is then *at least* `minutes` —
  // the walk ended before it was found. Charting these as equal to a walk that
  // hurt at the same minute would read a good day as a bad one.
  atLeast: boolean;
};

// Earliest point where pain was actually felt, else the full duration.
export function walkTolerance(walk: DomainWalk): WalkTolerance {
  const onsets = walk.painPoints
    .filter((point) => point.pain > PAIN_THRESHOLD)
    .map((point) => point.minuteMark);

  if (onsets.length === 0) {
    return { minutes: walk.durationMinutes, atLeast: true };
  }
  // Pain can't start after the walk ended; a stray reading beyond the duration
  // is clamped rather than reported as a tolerance longer than the walk.
  return {
    minutes: Math.min(Math.min(...onsets), walk.durationMinutes),
    atLeast: false,
  };
}

// Worst pain reached during the walk; null when none was recorded.
export function peakWalkPain(walk: DomainWalk): number | null {
  if (walk.painPoints.length === 0) return null;
  return Math.max(...walk.painPoints.map((point) => point.pain));
}

// A stretch of the walk at one pain level. Pain 0 is the pain-free stretch
// before the first reading — or after one that recorded the pain easing off.
export type PainBand = {
  fromMinute: number;
  toMinute: number;
  pain: number;
};

// Splits a walk into consecutive bands. A reading sets the level from its own
// minute until the next reading, so a walk that crept 1 -> 2 -> 3 is three
// bands, not one painted with its worst value.
export function walkPainBands(walk: DomainWalk): PainBand[] {
  const readings = [...walk.painPoints]
    .map((point) => ({
      // A reading logged past the end can't open a band beyond the walk.
      minuteMark: Math.min(point.minuteMark, walk.durationMinutes),
      pain: point.pain,
    }))
    .sort((a, b) => a.minuteMark - b.minuteMark);

  const bands: PainBand[] = [];
  let cursor = 0;
  let level = 0;

  for (const reading of readings) {
    // Two readings at the same minute: the later one wins, no empty band.
    if (reading.minuteMark > cursor) {
      bands.push({ fromMinute: cursor, toMinute: reading.minuteMark, pain: level });
      cursor = reading.minuteMark;
    }
    level = reading.pain;
  }
  if (cursor < walk.durationMinutes) {
    bands.push({ fromMinute: cursor, toMinute: walk.durationMinutes, pain: level });
  }
  return bands;
}

// A moment during the walk where the pain level changed.
export type PainReading = {
  atMinute: number;
  pain: number;
};

// The level changes in order, for reading a walk as a progression rather than
// a single worst number. Derived from the bands, so a tooltip listing the
// readings and a bar drawing them can never disagree. Two readings at the same
// level in a row are one change, and a walk that never hurt has none.
export function painProgression(bands: PainBand[]): PainReading[] {
  const readings: PainReading[] = [];
  // Every walk starts pain-free, so a first band above zero is itself a change.
  let previous = 0;
  for (const band of bands) {
    if (band.pain !== previous) {
      readings.push({ atMinute: band.fromMinute, pain: band.pain });
    }
    previous = band.pain;
  }
  return readings;
}

// One plotted walk: its day, where it sat in that day, and its tolerance.
export type WalkTolerancePoint = {
  date: string;
  // 0-based position within its day, so two walks on one date stay distinct.
  indexInDay: number;
  tolerance: WalkTolerance;
  durationMinutes: number;
  peakPain: number | null;
  // Consecutive level changes, for drawing the bar.
  painBands: PainBand[];
  painAfter: number | null;
  painDurationMinutes: number | null;
  steps: number | null;
  stepsBefore: number | null;
  startTime: string | null;
  hoursSincePhysio: number | null;
};

// Every walk across the given days, oldest first — one point per walk rather
// than per day, since two walks in a day can differ sharply.
export function walkToleranceSeries(days: DomainDay[]): WalkTolerancePoint[] {
  return days.flatMap((day) =>
    day.walks.map((walk, indexInDay) => ({
      date: day.date,
      indexInDay,
      tolerance: walkTolerance(walk),
      durationMinutes: walk.durationMinutes,
      peakPain: peakWalkPain(walk),
      painBands: walkPainBands(walk),
      painAfter: walk.painAfter,
      painDurationMinutes: walk.painDurationMinutes,
      steps: walk.steps,
      stepsBefore: walk.stepsBefore,
      startTime: walk.startTime,
      hoursSincePhysio: walk.hoursSincePhysio,
    })),
  );
}

// The best tolerance in a set of walks. A pain-free walk beats a painful one of
// the same length, since its real limit was never reached.
export function bestTolerance(walks: DomainWalk[]): WalkTolerance | null {
  let best: WalkTolerance | null = null;
  for (const walk of walks) {
    const tolerance = walkTolerance(walk);
    if (
      best == null ||
      tolerance.minutes > best.minutes ||
      (tolerance.minutes === best.minutes && tolerance.atLeast && !best.atLeast)
    ) {
      best = tolerance;
    }
  }
  return best;
}

// Mean tolerance over the given walks, for comparing one window against
// another. Censoring is ignored here: the average of a mixed set can only be
// read as "at least", and the caller is comparing like with like.
export function averageToleranceMinutes(walks: DomainWalk[]): number | null {
  if (walks.length === 0) return null;
  const total = walks.reduce(
    (sum, walk) => sum + walkTolerance(walk).minutes,
    0,
  );
  return total / walks.length;
}

// Every walk logged on the given days, flattened — the input to the summaries
// above when the caller is working from days rather than walks.
export function walksIn(days: DomainDay[]): DomainWalk[] {
  return days.flatMap((day) => day.walks);
}

// "2026-01-04" or "2026-01-04 · walk 2" — a day can hold several.
function walkLabel(point: WalkTolerancePoint): string {
  return point.indexInDay === 0
    ? point.date
    : `${point.date} · walk ${point.indexInDay + 1}`;
}

// How long the walk was against how bad it got. Walks with no pain reading are
// left out: they have no peak to plot, and a 0 would claim one.
export function walkLengthVsPeakPain(days: DomainDay[]): PairedPoint[] {
  return walkToleranceSeries(days)
    .filter((point) => point.peakPain != null)
    .map((point) => ({
      x: point.durationMinutes,
      y: point.peakPain!,
      label: walkLabel(point),
      date: point.date,
    }));
}

// How long the walk was against how far in pain started. Only walks that
// actually hurt qualify — a pain-free walk's "onset" is its own duration, so
// including it would lay points exactly on y = x and invent a correlation.
export function walkLengthVsPainOnset(days: DomainDay[]): PairedPoint[] {
  return walkToleranceSeries(days)
    .filter((point) => !point.tolerance.atLeast)
    .map((point) => ({
      x: point.durationMinutes,
      y: point.tolerance.minutes,
      label: walkLabel(point),
      date: point.date,
    }));
}
