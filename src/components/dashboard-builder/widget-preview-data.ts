// Fabricated data for the Add-widget picker's live previews (60 days of steps/pain/sleep/exercises,
// run through the same buildChartDataBundle real dashboards use), built from sine waves so it's deterministic.
import type { DomainDay, DomainExercise, DomainWalk } from "@/domain/types";
import { buildWidgetDataBundle } from "@/lib/widget-data";
import { addDays } from "@/domain/lag";
import {
  DEFAULT_FLARE_PAIN_THRESHOLD,
  PAIN_SCALE_MIN,
  PAIN_SCALE_MAX,
  PAIN_SCALE_STEP,
} from "@/domain/constants";
import type { FlareLogFields } from "@/lib/widget-data";
import type { WidgetRenderContext } from "./widget-registry";

const MOCK_DAY_COUNT = 60;
const MOCK_START_DATE = "2024-01-01";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// Rounds to the app's real pain step (0.5) so mock readings look like
// something a user could actually have logged.
function roundPain(value: number): number {
  const stepped = Math.round(value / PAIN_SCALE_STEP) * PAIN_SCALE_STEP;
  return clamp(stepped, PAIN_SCALE_MIN, PAIN_SCALE_MAX);
}

function wave(i: number, period: number, amplitude: number, phase = 0): number {
  return amplitude * Math.sin((i / period) * 2 * Math.PI + phase);
}

// Builds the 60-day fake history: a slow recovery trend plus periodic flare spikes and rest
// days, so charts needing variation (candlestick, scatters) have something to show.
function buildMockDays(): DomainDay[] {
  const days: DomainDay[] = [];

  for (let i = 0; i < MOCK_DAY_COUNT; i++) {
    const date = addDays(MOCK_START_DATE, i);
    const recovery = i / MOCK_DAY_COUNT; // 0 → 1 across the whole window
    const isFlareDay = i % 17 === 8;
    const isRestDay = i % 4 === 3;

    // 2.8 → 0.8: stays under the flare threshold (3) past the first couple
    // weeks, so flare days read as real exceptions against a calm baseline.
    const basePain = 2.8 - recovery * 2;
    const flareBump = isFlareDay ? 3 : 0;
    const painMorning = roundPain(basePain + wave(i, 6, 0.4) + flareBump * 0.6);
    const painDaytime = roundPain(
      basePain + 0.4 + wave(i, 6, 0.5, 1) + flareBump,
    );
    const painNight = roundPain(basePain - 0.3 + wave(i, 6, 0.4, 2) + flareBump * 0.3);

    const steps = isRestDay
      ? Math.round(clamp(2500 + wave(i, 10, 400), 1000, 4000))
      : Math.round(clamp(7500 + wave(i, 9, 1800) + recovery * 1500, 3000, 14000));

    // Correlated with pain so the sleep-vs-pain preview shows a relationship.
    const sleepHours = Number(
      clamp(7.4 - basePain * 0.15 + wave(i, 5, 0.5, 1), 4.5, 9).toFixed(1),
    );

    const exercises: DomainExercise[] = isRestDay
      ? []
      : [
          {
            sets: 3 + (i % 6 === 0 ? 1 : 0),
            durationOrReps: Math.round(clamp(25 + wave(i, 8, 6), 10, 45)),
            intensityMin: Math.round(clamp(35 + recovery * 25 + wave(i, 12, 5), 10, 90)),
            intensityMax: Math.round(clamp(48 + recovery * 25 + wave(i, 12, 5), 20, 100)),
          },
        ];

    // Walking tolerance improving across the window, with the later walks
    // finishing pain-free — the "at least this long" case the tolerance chart
    // has to distinguish from a walk that actually hurt.
    const walkMinutes = clamp(7 + recovery * 16 + wave(i, 7, 2), 4, 26);
    const painOnset = clamp(4 + recovery * 20 + wave(i, 5, 2.5) - flareBump * 2, 1.5, 32);
    const stayedPainFree = painOnset >= walkMinutes;
    // Roughly every third walking day gets a second, shorter post-physio walk
    // that hurts sooner — the pattern the grouped-by-day chart exists for.
    const hasSecondWalk = !isRestDay && i % 3 === 1;
    const secondMinutes = clamp(walkMinutes * 0.55, 3, 14);
    const secondOnset = clamp(painOnset * 0.5, 1, secondMinutes);

    const walks: DomainWalk[] = isRestDay
      ? []
      : [
          {
            durationMinutes: Number(walkMinutes.toFixed(2)),
            steps: Math.round(walkMinutes * 108),
            stepsBefore: Math.round(steps * 0.35),
            startTime: i % 2 === 0 ? "08:15" : "17:40",
            physioTiming: i % 3 === 0 ? "before" : "after",
            hoursSincePhysio: i % 3 === 0 ? null : 2.5,
            painAfter: stayedPainFree ? null : roundPain(basePain + 0.5),
            painDurationMinutes: stayedPainFree ? null : 20 + (i % 3) * 15,
            painPoints: stayedPainFree
              ? []
              : [
                  {
                    minuteMark: Number(painOnset.toFixed(2)),
                    pain: roundPain(1 + flareBump * 0.5),
                  },
                  {
                    minuteMark: Number(
                      Math.min(painOnset + 3, walkMinutes).toFixed(2),
                    ),
                    pain: roundPain(2 + flareBump * 0.6),
                  },
                ],
          },
          ...(hasSecondWalk
            ? [
                {
                  durationMinutes: Number(secondMinutes.toFixed(2)),
                  steps: Math.round(secondMinutes * 104),
                  stepsBefore: Math.round(steps * 0.72),
                  startTime: "16:20",
                  physioTiming: "after" as const,
                  hoursSincePhysio: 1.5,
                  painAfter: roundPain(basePain + 1),
                  painDurationMinutes: 35,
                  painPoints: [
                    {
                      minuteMark: Number(secondOnset.toFixed(2)),
                      pain: roundPain(1.5 + flareBump * 0.5),
                    },
                  ],
                },
              ]
            : []),
        ];

    days.push({
      date,
      walks,
      steps,
      painMorning,
      painDaytime,
      painNight,
      sleepHours,
      exercises,
    });
  }

  return days;
}

const MOCK_DAYS = buildMockDays();
export const MOCK_TODAY = addDays(MOCK_START_DATE, MOCK_DAY_COUNT - 1);

// The Flare review preview needs the log-level fields DomainDay drops (notes,
// activity tags, exercise names), so the mock days are widened back into the
// narrow log shape that builder reads — see FlareLogFields.
const MOCK_LOGS: FlareLogFields[] = MOCK_DAYS.map((day, i) => ({
  date: day.date,
  activityTags: i % 4 === 3 ? ["Rest"] : ["Walking"],
  generalNotes: i % 17 === 8 ? "Sore after a longer walk." : "",
  exercises: day.exercises.map((ex, j) => ({
    id: `mock-ex-${i}-${j}`,
    dailyLogId: `mock-log-${i}`,
    exerciseName: "Calf raise",
    unit: "seconds" as const,
    notes: null,
    ...ex,
  })),
}));

// Computed once at module load — the builder is pure and MOCK_DAYS never
// changes, so there's nothing to recompute on render.
export const MOCK_CHART_DATA_BUNDLE = buildWidgetDataBundle(
  MOCK_LOGS,
  MOCK_DAYS,
  MOCK_TODAY,
  DEFAULT_FLARE_PAIN_THRESHOLD,
);

// Trial flag: whether preview thumbnails show each chart's legend, independent of `compact`'s
// other behavior (Y-axis tick density, animation) — flip alone to compare with/without.
const PREVIEW_HIDE_LEGENDS = false;

// Render context for a preview thumbnail: full history, not editable, compact (drops Y-axis
// ticks/animation/r-value captions — no room at thumbnail size). `today` is a param since mock/real previews share this.
export function previewRenderContext(
  widgetType: string,
  today: string,
): WidgetRenderContext {
  return {
    widgetId: `preview-${widgetType}`,
    today,
    rangeDays: Infinity,
    autoScaleYAxis: false,
    flareThreshold: DEFAULT_FLARE_PAIN_THRESHOLD,
    fillHeight: true,
    compact: true,
    hideLegend: PREVIEW_HIDE_LEGENDS,
  };
}
