// /log overview: pick a date, then tap into whichever section has data for right now —
// logging happens in short separate visits throughout the day, not one long form.
import Link from "next/link";
import { getCurrentUser } from "@/auth/get-current-user";
import { dailyLogRepository } from "@/repositories";
import { resolveDateParam } from "@/lib/dates";
import { formatDurationMinutes } from "@/lib/duration";
import {
  painProgress,
  activityProgress,
  physioProgress,
  walksProgress,
  notesProgress,
} from "@/lib/log-summaries";

import { LogDateBar } from "@/components/ui/log/log-date-bar";
import { SegmentProgress } from "@/components/ui/log/segment-progress";
import { ClampedText } from "@/components/ui/log/clamped-text";
import { BoneFracture } from "lucide-react";
import { Dumbbell } from "lucide-react";
import { StickyNote } from "lucide-react";
import { Timer } from "lucide-react";
import {
  Sunrise,
  Sun,
  Moon,
  Footprints,
  BedDouble,
  StickyNoteCheck,
  SportShoe,
  Repeat2,
  Activity,
  Zap,
} from "lucide-react";
import styles from "./log-overview.module.css";
import { SERIES } from "@/components/charts/chart-theme";

// Always render at request time — the active date's log must be fresh.
export const dynamic = "force-dynamic";

export default async function LogOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date: dateParam } = await searchParams;
  const date = await resolveDateParam(dateParam);

  const user = await getCurrentUser();
  const existing = await dailyLogRepository.findByDate(user.id, date);

  const tiles = [
    {
      href: `/log/pain?date=${date}`,
      title: "Pain",
      // Single icon: pain readings are all one kind of input (0-10 scale, 3x/day).
      icons: [<BoneFracture key="pain" size={16} />],
      badgeStyle: {
        background: `color-mix(in srgb, ${SERIES.pain} 14%, transparent)`,
        color: SERIES.pain,
      },
      fillBody: false,
      summary: (
        <div className={styles.summaryContainer}>
          <span className={styles.summaryText}>
            <Sunrise size={14} /> {existing?.painMorning ?? "—"}
          </span>

          <span className={styles.summaryText}>
            <Sun size={14} /> {existing?.painDaytime ?? "—"}
          </span>

          <span className={styles.summaryText}>
            <Moon size={14} /> {existing?.painNight ?? "—"}
          </span>
        </div>
      ),
      progress: painProgress(existing),
    },
    {
      href: `/log/activity?date=${date}`,
      title: "Activity",
      icons: [<Zap key="activity" size={16} />],
      badgeStyle: {
        background: `color-mix(in srgb, ${SERIES.steps} 14%, transparent)`,
        color: SERIES.steps,
      },
      fillBody: false,
      summary: (
        <div className={styles.summaryContainer}>
          <span className={styles.summaryText}>
            <Footprints size={14} /> {existing?.steps ?? "—"}
          </span>

          <span className={styles.summaryText}>
            <BedDouble size={14} />{" "}
            {existing?.sleepHours != null ? `${existing.sleepHours} hrs` : "—"}
          </span>
        </div>
      ),
      progress: activityProgress(existing),
    },

    {
      href: `/log/physio?date=${date}`,
      title: "Physio exercises",
      icons: [<Dumbbell key="exercise" size={16} />],
      badgeStyle: {
        background: `color-mix(in srgb, ${SERIES.load} 14%, transparent)`,
        color: SERIES.load,
      },
      fillBody: false,
      // summary: physioSummary(existing),
      summary: (
        <div className={styles.summaryContainer} id={styles.exerciseSummary}>
          {existing?.exercises.length ? (
            existing?.exercises.map((exercise) => {
              // Displays exercise intensity correctly for all cases (if intensityMin is empty, if intensityMax is empty, both empty, or both full)
              let exerciseIntensity = ``;

              // Only display intensityMin (if intensityMax does not exist or is not larger than intensityMin)
              if (
                exercise.intensityMin != null &&
                (exercise.intensityMax == null ||
                  exercise.intensityMax <= exercise.intensityMin)
              ) {
                exerciseIntensity = `${exercise.intensityMin}`;
              }
              // Display intensityMin - intensityMax (if both are valid, and intensityMax is larger than intensityMin)
              else if (
                exercise.intensityMin != null &&
                exercise.intensityMax != null &&
                exercise.intensityMax > exercise.intensityMin
              ) {
                exerciseIntensity = `${exercise.intensityMin}–${exercise.intensityMax}`;
              }
              // Display only intensityMax if intensityMin is missing
              else if (
                exercise.intensityMin == null &&
                exercise.intensityMax != null
              ) {
                exerciseIntensity = `${exercise.intensityMax}`;
              }
              return (
                <div key={exercise.id} className={styles.exerciseContainer}>
                  <span
                    className={styles.summaryText}
                    id={styles.exerciseTitle}
                  >
                    <SportShoe size={14} />
                    {exercise.exerciseName}
                  </span>
                  <div className={styles.exerciseStats}>
                    <span className={styles.summaryText}>
                      <Repeat2 size={14} />
                      {exercise.sets}×{exercise.durationOrReps}
                    </span>

                    {exerciseIntensity ? (
                      <span className={styles.summaryText}>
                        <Activity size={14} />
                        {exerciseIntensity}%
                      </span>
                    ) : (
                      "—"
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <span className={styles.summaryText}>
              <SportShoe size={14} /> —
            </span>
          )}
        </div>
      ),
      progress: physioProgress(existing),
    },
    {
      href: `/log/walks?date=${date}`,
      title: "Timed walks",
      icons: [<Timer key="walks" size={16} />],
      badgeStyle: {
        background: `color-mix(in srgb, ${SERIES.steps} 14%, transparent)`,
        color: SERIES.steps,
      },
      fillBody: false,
      summary: (
        <div className={`${styles.summaryContainer} ${styles.walkSummary}`}>
          {existing?.walks.length ? (
            existing.walks.map((walk) => {
              const firstPain = walk.painPoints[0];
              return (
                <div key={walk.id} className={styles.walkContainer}>
                  <span className={styles.summaryText}>
                    <Timer size={14} />
                    {formatDurationMinutes(walk.durationMinutes)}
                  </span>
                  <div className={styles.walkStats}>
                    {walk.steps != null && (
                      <span className={styles.summaryText}>
                        <Footprints size={14} />
                        {walk.steps.toLocaleString()}
                      </span>
                    )}
                    <span className={styles.summaryText}>
                      <BoneFracture size={14} />
                      {firstPain
                        ? `${firstPain.pain} at ${formatDurationMinutes(firstPain.minuteMark)}`
                        : "none"}
                    </span>
                  </div>
                </div>
              );
            })
          ) : (
            <span className={styles.summaryText}>
              <Timer size={14} /> —
            </span>
          )}
        </div>
      ),
      progress: walksProgress(existing),
    },
    {
      href: `/log/notes?date=${date}`,
      title: "Notes",
      icons: [<StickyNote key="notes" size={16} />],
      badgeStyle: {
        background: `color-mix(in srgb, ${SERIES.holdVolume} 14%, transparent)`,
        color: SERIES.holdVolume,
      },
      fillBody: true,
      summary: (
        <div className={styles.notesSummaryRow}>
          <StickyNoteCheck size={14} className={styles.notesSummaryIcon} />
          <ClampedText>{existing?.generalNotes ?? "—"}</ClampedText>
        </div>
      ),
      progress: notesProgress(existing),
    },
  ];

  return (
    <main className="page" style={{ maxWidth: "36rem" }}>
      <header className="page-header">
        <h1>Daily log</h1>
        <p className="subtitle">Pick what you&apos;re logging right now.</p>
      </header>

      <LogDateBar date={date}>
        <div className={styles.tiles}>
          {tiles.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={`${styles.tile} ${t.progress.filled === 0 ? styles.tileEmpty : ""}`}
            >
              <SegmentProgress
                filled={t.progress.filled}
                total={t.progress.total}
              />
              <div
                className={`${styles.tileBody}${t.fillBody ? ` ${styles.tileBodyFill}` : ""}`}
              >
                <div className={styles.tileHeader}>
                  <span className={styles.tileTitle}>{t.title}</span>
                  <span className={styles.iconBadge} style={t.badgeStyle}>
                    {t.icons}
                  </span>
                </div>
                <span
                  className={`${styles.tileSummary}${t.fillBody ? ` ${styles.tileSummaryFill}` : ""}`}
                >
                  {t.summary}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </LogDateBar>

      <div className={styles.footerLinks}>
        <Link href={`/log/review?date=${date}`} className={styles.reviewLink}>
          Review full day →
        </Link>
        <Link href="/log/import" className={styles.importLink}>
          Import from spreadsheet
        </Link>
      </div>
    </main>
  );
}
