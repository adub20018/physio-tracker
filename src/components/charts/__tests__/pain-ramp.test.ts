import { describe, expect, it } from "vitest";
import { painBandColor, SEVERITY_COLOR } from "../pain-ramp";

const THRESHOLD = 3;

describe("painBandColor", () => {
  it("returns the palette's own colour at each anchor", () => {
    expect(painBandColor(0, THRESHOLD)).toBe(SEVERITY_COLOR.none);
    expect(painBandColor(1, THRESHOLD)).toBe(SEVERITY_COLOR.mild);
    expect(painBandColor(2, THRESHOLD)).toBe(SEVERITY_COLOR.elevated);
    expect(painBandColor(3, THRESHOLD)).toBe(SEVERITY_COLOR.flare);
  });

  it("gives half-steps their own shade", () => {
    // The point of the ramp: 1.5 used to render identically to 1.
    expect(painBandColor(1.5, THRESHOLD)).toBe(
      `color-mix(in srgb, ${SEVERITY_COLOR.elevated} 50%, ${SEVERITY_COLOR.mild})`,
    );
    expect(painBandColor(2.5, THRESHOLD)).toBe(
      `color-mix(in srgb, ${SEVERITY_COLOR.flare} 50%, ${SEVERITY_COLOR.elevated})`,
    );
    expect(painBandColor(0.5, THRESHOLD)).toBe(
      `color-mix(in srgb, ${SEVERITY_COLOR.mild} 50%, ${SEVERITY_COLOR.none})`,
    );
  });

  it("distinguishes every half-step from its neighbours", () => {
    const shades = [0, 0.5, 1, 1.5, 2, 2.5, 3].map((p) =>
      painBandColor(p, THRESHOLD),
    );
    expect(new Set(shades).size).toBe(shades.length);
  });

  it("saturates at and above the flare threshold", () => {
    expect(painBandColor(3, THRESHOLD)).toBe(SEVERITY_COLOR.flare);
    expect(painBandColor(7, THRESHOLD)).toBe(SEVERITY_COLOR.flare);
    expect(painBandColor(10, THRESHOLD)).toBe(SEVERITY_COLOR.flare);
  });

  it("follows a higher flare threshold", () => {
    // With flare at 5, a 3 is only part way up rather than full red.
    expect(painBandColor(5, 5)).toBe(SEVERITY_COLOR.flare);
    expect(painBandColor(3.5, 5)).toBe(
      `color-mix(in srgb, ${SEVERITY_COLOR.flare} 50%, ${SEVERITY_COLOR.elevated})`,
    );
  });

  it("keeps the stops in order when the threshold is low", () => {
    // A threshold at or below the "elevated" anchor would otherwise invert
    // the ramp; the top stop is floored at 2.5.
    for (const threshold of [1, 2, 2.5]) {
      expect(painBandColor(0, threshold)).toBe(SEVERITY_COLOR.none);
      expect(painBandColor(2, threshold)).toBe(SEVERITY_COLOR.elevated);
      expect(painBandColor(10, threshold)).toBe(SEVERITY_COLOR.flare);
    }
  });

  it("treats a negative reading as none", () => {
    expect(painBandColor(-1, THRESHOLD)).toBe(SEVERITY_COLOR.none);
  });
});
