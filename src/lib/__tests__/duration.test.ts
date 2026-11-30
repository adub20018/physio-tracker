import { describe, expect, it } from "vitest";
import { formatDurationMinutes, parseDurationMinutes } from "../duration";

describe("parseDurationMinutes", () => {
  it("reads minutes:seconds", () => {
    expect(parseDurationMinutes("6:13")).toBeCloseTo(6 + 13 / 60, 10);
    expect(parseDurationMinutes("4:36")).toBeCloseTo(4.6, 10);
    expect(parseDurationMinutes("0:30")).toBeCloseTo(0.5, 10);
    expect(parseDurationMinutes("12:00")).toBe(12);
  });

  it("reads hours:minutes:seconds", () => {
    // The case that used to be wrong: "1:30" is 1m30s, so an hour-plus walk
    // has to say so explicitly.
    expect(parseDurationMinutes("1:30:00")).toBe(90);
    expect(parseDurationMinutes("1:00:00")).toBe(60);
    expect(parseDurationMinutes("2:05:30")).toBeCloseTo(125.5, 10);
  });

  it("reads two parts as minutes:seconds, never hours:minutes", () => {
    expect(parseDurationMinutes("1:30")).toBeCloseTo(1.5, 10);
    expect(parseDurationMinutes("90:00")).toBe(90);
  });

  it("reads plain and decimal minutes", () => {
    expect(parseDurationMinutes("6")).toBe(6);
    expect(parseDurationMinutes("6.2")).toBe(6.2);
    expect(parseDurationMinutes("0.25")).toBe(0.25);
  });

  it("tolerates surrounding whitespace", () => {
    expect(parseDurationMinutes("  6:13  ")).toBeCloseTo(6 + 13 / 60, 10);
  });

  it("returns null for blank input", () => {
    expect(parseDurationMinutes("")).toBeNull();
    expect(parseDurationMinutes("   ")).toBeNull();
  });

  it("rejects anything that isn't a duration", () => {
    for (const bad of ["abc", "6:", ":30", "6:5", "6:60", "6:99", "-3", "6,2", "1:2:3", "1:60:00", "1:30:60", "::"]) {
      expect(parseDurationMinutes(bad), bad).toBeNull();
    }
  });
});

describe("formatDurationMinutes", () => {
  it("writes minutes:seconds with a padded second", () => {
    expect(formatDurationMinutes(6.2)).toBe("6:12");
    expect(formatDurationMinutes(0.5)).toBe("0:30");
    expect(formatDurationMinutes(12)).toBe("12:00");
  });

  it("is blank for a missing duration", () => {
    expect(formatDurationMinutes(null)).toBe("");
  });

  it("writes hours:minutes:seconds past an hour", () => {
    // 90 minutes as "90:00" is technically readable but nobody writes that.
    expect(formatDurationMinutes(90)).toBe("1:30:00");
    expect(formatDurationMinutes(60)).toBe("1:00:00");
    expect(formatDurationMinutes(59.5)).toBe("59:30");
  });

  it("round-trips a typed minutes:seconds value unchanged", () => {
    // The editing path goes text -> minutes -> text, so a saved walk must
    // reopen showing exactly what was typed.
    for (const text of ["6:13", "0:05", "4:36", "45:00", "1:59", "1:30:00", "2:05:30"]) {
      expect(formatDurationMinutes(parseDurationMinutes(text))).toBe(text);
    }
  });
});
