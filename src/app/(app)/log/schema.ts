// Zod schemas for the daily log flow, one per independently-saving section.
// Every server action validates against one before touching the DB (reachable by direct POST).
import { z } from "zod";
import { PAIN_SCALE_MAX, PAIN_SCALE_MIN, PAIN_SCALE_STEP } from "@/domain/constants";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date");

// A pain reading: 0–10 in 0.5 steps, or null when not recorded.
const painValue = z
  .number()
  .min(PAIN_SCALE_MIN)
  .max(PAIN_SCALE_MAX)
  .multipleOf(PAIN_SCALE_STEP)
  .nullable();

// Free-text field: trimmed, empty becomes null so the DB never stores "".
const optionalText = z
  .string()
  .transform((s) => s.trim())
  .transform((s) => (s.length > 0 ? s : null))
  .nullable();

// A pain-type/activity tag: either one of the suggested chips or a custom
// value the user typed — bounded so nobody pastes a paragraph into a chip.
const tag = z.string().trim().min(1).max(40);

export const exerciseSchema = z
  .object({
    exerciseName: z.string().trim().min(1, "Exercise name is required"),
    sets: z.number().int().min(1).max(99),
    durationOrReps: z.number().int().min(1).max(999),
    unit: z.enum(["seconds", "reps"]),
    intensityMin: z.number().min(0).max(100).nullable(),
    intensityMax: z.number().min(0).max(100).nullable(),
    notes: optionalText,
  })
  .refine(
    (ex) =>
      ex.intensityMin == null || ex.intensityMax == null || ex.intensityMin <= ex.intensityMax,
    { message: "Intensity min must be ≤ max", path: ["intensityMin"] }
  );

// One pain reading taken during a walk: "4/10 at 7 minutes in".
const walkPainPointSchema = z.object({
  minuteMark: z.number().min(0).max(600),
  pain: z
    .number()
    .min(PAIN_SCALE_MIN)
    .max(PAIN_SCALE_MAX)
    .multipleOf(PAIN_SCALE_STEP),
});

export const walkSchema = z
  .object({
    // 24-hour "HH:MM"; optional, since the elapsed minutes matter more.
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a 24-hour time like 07:30")
      .nullable(),
    durationMinutes: z.number().min(0.5).max(600),
    steps: z.number().int().min(0).max(200000).nullable(),
    stepsBefore: z.number().int().min(0).max(200000).nullable(),
    physioTiming: z.enum(["before", "after"]).nullable(),
    hoursSincePhysio: z.number().min(0).max(24).nullable(),
    painAfter: painValue,
    // Minutes; a flare that outlasts the day is capped at 24h.
    painDurationMinutes: z.number().min(0).max(1440).nullable(),
    notes: optionalText,
    painPoints: z.array(walkPainPointSchema).max(20),
  })
  .refine((w) => w.painPoints.every((p) => p.minuteMark <= w.durationMinutes), {
    message: "A pain reading can't be after the walk ended",
    path: ["painPoints"],
  })
  // "Hours since" only means anything once physio has happened.
  .refine((w) => w.hoursSincePhysio == null || w.physioTiming === "after", {
    message: "Only set hours since physio for a walk after physio",
    path: ["hoursSincePhysio"],
  });

export const walksSectionSchema = z.object({
  date: isoDate,
  walks: z.array(walkSchema).max(20),
});
export type WalkValues = z.infer<typeof walkSchema>;
export type WalksSectionValues = z.infer<typeof walksSectionSchema>;

export const painSectionSchema = z.object({
  date: isoDate,
  painMorning: painValue,
  painDaytime: painValue,
  painNight: painValue,
  painTypes: z.array(tag).max(20),
});
export type PainSectionValues = z.infer<typeof painSectionSchema>;

export const activitySectionSchema = z.object({
  date: isoDate,
  steps: z.number().int().min(0).max(200000).nullable(),
  sleepHours: z.number().min(0).max(24).nullable(),
  activityTags: z.array(tag).max(20),
});
export type ActivitySectionValues = z.infer<typeof activitySectionSchema>;

export const physioSectionSchema = z.object({
  date: isoDate,
  exercises: z.array(exerciseSchema).max(20),
});
export type PhysioSectionValues = z.infer<typeof physioSectionSchema>;

export const notesSectionSchema = z.object({
  date: isoDate,
  generalNotes: optionalText,
});
export type NotesSectionValues = z.infer<typeof notesSectionSchema>;
