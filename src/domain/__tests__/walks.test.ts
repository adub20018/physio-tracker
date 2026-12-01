import { describe, expect, it } from "vitest";
import {
  averageToleranceMinutes,
  bestTolerance,
  peakWalkPain,
  walkTolerance,
  walkLengthVsPainOnset,
  walkLengthVsPeakPain,
  walkToleranceSeries,
  walksIn,
} from "../walks";
import type { DomainDay, DomainWalk } from "../types";

function walk(
  durationMinutes: number,
  painPoints: { minuteMark: number; pain: number }[] = [],
  overrides: Partial<DomainWalk> = {},
): DomainWalk {
  return {
    durationMinutes,
    steps: null,
    stepsBefore: null,
    startTime: null,
    physioTiming: null,
    hoursSincePhysio: null,
    painAfter: null,
    painDurationMinutes: null,
    painPoints,
    ...overrides,
  };
}

function day(date: string, walks: DomainWalk[]): DomainDay {
  return {
    date,
    steps: null,
    painMorning: null,
    painDaytime: null,
    painNight: null,
    sleepHours: null,
    exercises: [],
    walks,
  };
}

describe("walkTolerance", () => {
  it("reports the first minute pain was felt", () => {
    const result = walkTolerance(
      walk(12, [
        { minuteMark: 4.6, pain: 2 },
        { minuteMark: 9, pain: 4 },
      ]),
    );
    expect(result).toEqual({ minutes: 4.6, atLeast: false });
  });

  it("takes the earliest onset even when readings are out of order", () => {
    const result = walkTolerance(
      walk(12, [
        { minuteMark: 9, pain: 4 },
        { minuteMark: 4.6, pain: 2 },
      ]),
    );
    expect(result.minutes).toBe(4.6);
  });

  it("treats a pain-free walk as 'at least' its full duration", () => {
    // The limit wasn't found — the walk just ended. Charting this as equal to
    // a walk that hurt at minute 20 would read a good day as a bad one.
    expect(walkTolerance(walk(20))).toEqual({ minutes: 20, atLeast: true });
  });

  it("does not count a recorded zero as pain", () => {
    // "I checked at 5 minutes and it didn't hurt" is not an onset.
    expect(walkTolerance(walk(20, [{ minuteMark: 5, pain: 0 }]))).toEqual({
      minutes: 20,
      atLeast: true,
    });
  });

  it("clamps an onset recorded past the end of the walk", () => {
    expect(walkTolerance(walk(10, [{ minuteMark: 14, pain: 3 }])).minutes).toBe(10);
  });
});

describe("peakWalkPain", () => {
  it("takes the worst reading", () => {
    expect(
      peakWalkPain(
        walk(12, [
          { minuteMark: 4, pain: 2 },
          { minuteMark: 9, pain: 4.5 },
          { minuteMark: 11, pain: 3 },
        ]),
      ),
    ).toBe(4.5);
  });

  it("is null when nothing was recorded", () => {
    expect(peakWalkPain(walk(12))).toBeNull();
  });
});

describe("bestTolerance", () => {
  it("picks the longest", () => {
    const result = bestTolerance([
      walk(10, [{ minuteMark: 6, pain: 2 }]),
      walk(14, [{ minuteMark: 9, pain: 1 }]),
    ]);
    expect(result).toEqual({ minutes: 9, atLeast: false });
  });

  it("prefers a pain-free walk over a painful one of the same length", () => {
    // Both read "10 minutes", but only one of them found the limit.
    const result = bestTolerance([
      walk(10, [{ minuteMark: 10, pain: 3 }]),
      walk(10),
    ]);
    expect(result).toEqual({ minutes: 10, atLeast: true });
  });

  it("is null with no walks", () => {
    expect(bestTolerance([])).toBeNull();
  });
});

describe("averageToleranceMinutes", () => {
  it("averages across walks", () => {
    expect(
      averageToleranceMinutes([
        walk(10, [{ minuteMark: 4, pain: 2 }]),
        walk(12, [{ minuteMark: 8, pain: 2 }]),
      ]),
    ).toBe(6);
  });

  it("is null with no walks", () => {
    expect(averageToleranceMinutes([])).toBeNull();
  });
});

describe("walkToleranceSeries", () => {
  it("emits one point per walk, keeping two walks on a day distinct", () => {
    const series = walkToleranceSeries([
      day("2026-01-01", [
        walk(8, [{ minuteMark: 3, pain: 2 }]),
        walk(15),
      ]),
      day("2026-01-02", []),
      day("2026-01-03", [walk(12, [{ minuteMark: 7, pain: 1 }])]),
    ]);

    expect(series).toHaveLength(3);
    expect(series.map((p) => [p.date, p.indexInDay])).toEqual([
      ["2026-01-01", 0],
      ["2026-01-01", 1],
      ["2026-01-03", 0],
    ]);
    expect(series[0].tolerance).toEqual({ minutes: 3, atLeast: false });
    expect(series[1].tolerance).toEqual({ minutes: 15, atLeast: true });
  });

  it("carries the context fields through for the relationship charts", () => {
    const [point] = walkToleranceSeries([
      day("2026-01-01", [
        walk(10, [{ minuteMark: 4, pain: 2 }], {
          steps: 900,
          stepsBefore: 4200,
          startTime: "17:40",
          hoursSincePhysio: 2.5,
          painAfter: 3,
          painDurationMinutes: 45,
        }),
      ]),
    ]);
    expect(point.stepsBefore).toBe(4200);
    expect(point.startTime).toBe("17:40");
    expect(point.hoursSincePhysio).toBe(2.5);
    expect(point.painAfter).toBe(3);
    expect(point.painDurationMinutes).toBe(45);
    expect(point.peakPain).toBe(2);
  });

  it("is empty when no walks were logged", () => {
    expect(walkToleranceSeries([day("2026-01-01", [])])).toEqual([]);
  });
});

describe("walksIn", () => {
  it("flattens walks across days", () => {
    const days = [
      day("2026-01-01", [walk(8), walk(10)]),
      day("2026-01-02", []),
      day("2026-01-03", [walk(12)]),
    ];
    expect(walksIn(days)).toHaveLength(3);
  });
});

describe("walkLengthVsPeakPain", () => {
  it("pairs duration against the worst reading", () => {
    const points = walkLengthVsPeakPain([
      day("2026-01-01", [
        walk(10, [
          { minuteMark: 4, pain: 2 },
          { minuteMark: 8, pain: 5 },
        ]),
      ]),
    ]);
    expect(points).toEqual([
      { x: 10, y: 5, label: "2026-01-01", date: "2026-01-01" },
    ]);
  });

  it("leaves out walks with no pain recorded", () => {
    // No peak exists; plotting 0 would claim the walk was measured as painless
    // when it simply wasn't rated.
    const points = walkLengthVsPeakPain([
      day("2026-01-01", [walk(12), walk(9, [{ minuteMark: 3, pain: 2 }])]),
    ]);
    expect(points).toHaveLength(1);
    expect(points[0].y).toBe(2);
  });

  it("labels the second walk of a day distinctly", () => {
    const points = walkLengthVsPeakPain([
      day("2026-01-01", [
        walk(10, [{ minuteMark: 4, pain: 2 }]),
        walk(6, [{ minuteMark: 2, pain: 3 }]),
      ]),
    ]);
    expect(points.map((p) => p.label)).toEqual([
      "2026-01-01",
      "2026-01-01 · walk 2",
    ]);
  });
});

describe("walkLengthVsPainOnset", () => {
  it("pairs duration against when pain started", () => {
    const points = walkLengthVsPainOnset([
      day("2026-01-01", [walk(12, [{ minuteMark: 4.6, pain: 2 }])]),
    ]);
    expect(points).toEqual([
      { x: 12, y: 4.6, label: "2026-01-01", date: "2026-01-01" },
    ]);
  });

  it("excludes pain-free walks so they can't fake a correlation", () => {
    // A pain-free walk's "onset" is its own duration, so it would sit exactly
    // on y = x and drag the correlation toward a perfect relationship.
    const points = walkLengthVsPainOnset([
      day("2026-01-01", [walk(20), walk(10, [{ minuteMark: 6, pain: 2 }])]),
      day("2026-01-02", [walk(15)]),
    ]);
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ x: 10, y: 6 });
  });

  it("is empty when nothing has hurt yet", () => {
    expect(walkLengthVsPainOnset([day("2026-01-01", [walk(20)])])).toEqual([]);
  });
});
