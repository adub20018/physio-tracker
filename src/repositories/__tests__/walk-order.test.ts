import { describe, expect, it } from "vitest";
import { byTimeOfDay } from "../walk-order";

const walk = (startTime: string | null, sortOrder = 0) => ({
  startTime,
  sortOrder,
});

// The order a day's walks come back in, as the chart and form see them.
const order = (walks: ReturnType<typeof walk>[]) =>
  [...walks].sort(byTimeOfDay).map((w) => w.startTime ?? `(untimed ${w.sortOrder})`);

describe("byTimeOfDay", () => {
  it("puts the earlier walk first regardless of entry order", () => {
    // The bug: a day's second-entered walk was the morning one, and it
    // rendered second because nothing sorted by the clock.
    expect(order([walk("16:20", 0), walk("08:15", 1)])).toEqual([
      "08:15",
      "16:20",
    ]);
  });

  it("orders across midday and evening", () => {
    expect(
      order([walk("17:40", 0), walk("07:05", 1), walk("12:30", 2)]),
    ).toEqual(["07:05", "12:30", "17:40"]);
  });

  it("compares as clock time, not as a number", () => {
    // "9:00" would beat "10:00" numerically; zero-padding is what makes a
    // plain string comparison correct, and the time input always pads.
    expect(order([walk("10:00", 0), walk("09:00", 1)])).toEqual([
      "09:00",
      "10:00",
    ]);
  });

  it("sends untimed walks to the end", () => {
    expect(order([walk(null, 0), walk("08:15", 1)])).toEqual([
      "08:15",
      "(untimed 0)",
    ]);
  });

  it("keeps untimed walks in the order they were entered", () => {
    // Nothing else can order them, and without this they would shuffle
    // between page loads.
    expect(order([walk(null, 2), walk(null, 0), walk(null, 1)])).toEqual([
      "(untimed 0)",
      "(untimed 1)",
      "(untimed 2)",
    ]);
  });

  it("falls back to entered order when two walks share a time", () => {
    expect(order([walk("08:15", 1), walk("08:15", 0)])).toEqual([
      "08:15",
      "08:15",
    ]);
    expect([...[walk("08:15", 1), walk("08:15", 0)]].sort(byTimeOfDay)[0].sortOrder).toBe(0);
  });
});
