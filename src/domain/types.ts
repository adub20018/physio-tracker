// Domain input shapes. domain/ imports nothing from the rest of the app
// (PLAN.md §5), so this is its own minimal view of a logged day.

// One physio exercise entry as the domain sees it.
export type DomainExercise = {
  sets: number;
  durationOrReps: number;
  // % load range; null when not recorded.
  intensityMin: number | null;
  intensityMax: number | null;
};

// One pain reading taken during a walk, in minutes from the walk's own start.
export type DomainWalkPainPoint = {
  minuteMark: number;
  pain: number;
};

// One timed walk. Its date comes from the day that owns it.
export type DomainWalk = {
  durationMinutes: number;
  steps: number | null;
  stepsBefore: number | null;
  startTime: string | null;
  physioTiming: "before" | "after" | null;
  hoursSincePhysio: number | null;
  painAfter: number | null;
  painDurationMinutes: number | null;
  painPoints: DomainWalkPainPoint[];
};

// One logged day as the domain sees it. Dates are ISO YYYY-MM-DD strings.
export type DomainDay = {
  date: string;
  steps: number | null;
  painMorning: number | null;
  painDaytime: number | null;
  painNight: number | null;
  sleepHours: number | null;
  exercises: DomainExercise[];
  walks: DomainWalk[];
};
