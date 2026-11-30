// The Walks section's own form — timed walks plus the pain readings taken during
// them. Separate from Physio exercises on purpose: physio load sums every row in
// that table, so walking tolerance has to live elsewhere to leave it alone.
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@primereact/ui/button";
import { Label } from "@primereact/ui/label";
import { Textarea } from "@primereact/ui/textarea";
import { InputText } from "@primereact/ui/inputtext";
import { ToggleButton } from "@primereact/ui/togglebutton";
import { ToggleButtonGroup } from "@primereact/ui/togglebuttongroup";
import { Message } from "@primereact/ui/message";
import { Trash2 } from "lucide-react";
import {
  NumberField,
  DurationField,
  BLANK_WALK,
  BLANK_WALK_PAIN_POINT,
  type WalkDraft,
} from "./log-fields";
import { parseDurationMinutes } from "@/lib/duration";
import { saveWalksSection } from "@/app/(app)/log/actions";
import type { SaveResult } from "@/app/(app)/log/actions";
import type { WalksSectionValues } from "@/app/(app)/log/schema";
import { ButtonSpinner } from "@/components/ui/shared/button-spinner";
import {
  PAIN_SCALE_MAX,
  PAIN_SCALE_MIN,
  PAIN_SCALE_STEP,
} from "@/domain/constants";
import styles from "./log-shared.module.css";

export type WalksSectionInit = {
  date: string;
  walks: WalkDraft[];
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

type WalkFieldErrors = {
  durationText?: string;
  startTime?: string;
  hoursSincePhysio?: string;
  painPoints?: string;
};

function validateWalks(walks: WalkDraft[]): WalkFieldErrors[] {
  return walks.map((walk) => {
    const errors: WalkFieldErrors = {};
    const duration = parseDurationMinutes(walk.durationText);
    if (walk.durationText.trim() === "") {
      errors.durationText = "How long did you walk for?";
    } else if (duration == null) {
      errors.durationText =
        "Use mm:ss (6:13), h:mm:ss (1:30:00), or minutes (6.2).";
    }
    if (walk.startTime !== "" && !TIME_PATTERN.test(walk.startTime)) {
      errors.startTime = "Use a 24-hour time like 07:30.";
    }
    if (walk.hoursSincePhysio != null && walk.physioTiming !== "after") {
      errors.hoursSincePhysio = "Only applies to a walk after physio.";
    }
    const points = walk.painPoints;
    const minutes = points.map((p) => parseDurationMinutes(p.minuteText));
    if (points.some((p, i) => p.pain == null || minutes[i] == null)) {
      errors.painPoints =
        "Every reading needs a time (mm:ss, like 4:36) and a level.";
    } else if (
      duration != null &&
      minutes.some((m) => m != null && m > duration)
    ) {
      errors.painPoints = "A reading cannot be after the walk ended.";
    }
    return errors;
  });
}

export function WalksSectionForm({ init }: { init: WalksSectionInit }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<SaveResult | null>(null);
  const [walks, setWalks] = useState<WalkDraft[]>(init.walks);
  const [errors, setErrors] = useState<WalkFieldErrors[]>([]);

  function updateWalk(index: number, patch: Partial<WalkDraft>) {
    setWalks((list) =>
      list.map((walk, i) => (i === index ? { ...walk, ...patch } : walk)),
    );
    // Clear only what was just edited, matching the other section forms.
    setErrors((errs) =>
      errs.map((err, i) => {
        if (i !== index) return err;
        const next = { ...err };
        if ("durationText" in patch) {
          delete next.durationText;
          delete next.painPoints;
        }
        if ("startTime" in patch) delete next.startTime;
        if ("hoursSincePhysio" in patch || "physioTiming" in patch) {
          delete next.hoursSincePhysio;
        }
        if ("painPoints" in patch) delete next.painPoints;
        return next;
      }),
    );
  }

  function updatePainPoint(
    walkIndex: number,
    pointIndex: number,
    patch: Partial<{ minuteText: string; pain: number | null }>,
  ) {
    const walk = walks[walkIndex];
    updateWalk(walkIndex, {
      painPoints: walk.painPoints.map((point, i) =>
        i === pointIndex ? { ...point, ...patch } : point,
      ),
    });
  }

  function submit() {
    const fieldErrors = validateWalks(walks);
    if (fieldErrors.some((err) => Object.keys(err).length > 0)) {
      setErrors(fieldErrors);
      setResult(null);
      return;
    }

    const payload: WalksSectionValues = {
      date: init.date,
      walks: walks.map((walk) => ({
        startTime: walk.startTime === "" ? null : walk.startTime,
        // Validated above — parses by this point.
        durationMinutes: parseDurationMinutes(walk.durationText)!,
        steps: walk.steps,
        stepsBefore: walk.stepsBefore,
        physioTiming: walk.physioTiming === "" ? null : walk.physioTiming,
        hoursSincePhysio: walk.hoursSincePhysio,
        painAfter: walk.painAfter,
        painDurationMinutes: walk.painDurationMinutes,
        notes: walk.notes.trim() === "" ? null : walk.notes,
        painPoints: walk.painPoints.map((point) => ({
          minuteMark: parseDurationMinutes(point.minuteText)!,
          pain: point.pain!,
        })),
      })),
    };
    startTransition(async () => {
      const res = await saveWalksSection(payload);
      if (res.ok) {
        router.push(`/log?date=${res.date}`);
      } else {
        setResult(res);
      }
    });
  }

  function addWalk() {
    setWalks((list) => [...list, { ...BLANK_WALK, painPoints: [] }]);
    setErrors((errs) => [...errs, {}]);
  }

  function removeWalk(index: number) {
    setWalks((list) => list.filter((_, j) => j !== index));
    setErrors((errs) => errs.filter((_, j) => j !== index));
  }

  return (
    <div className={styles.form}>
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Timed walks</h2>
        <p className={styles.hint}>
          How long you walked before pain came on is the number that shows
          progress. Add a reading each time the pain changed.
        </p>

        {walks.map((walk, i) => {
          const err = errors[i] ?? {};
          return (
            <div key={i} className={styles.exerciseCard}>
              <div className={styles.exerciseHeader}>
                <span className={styles.fieldLabel}>Walk {i + 1}</span>
                <Button
                  size="small"
                  severity="danger"
                  variant="text"
                  onClick={() => removeWalk(i)}
                  aria-label={`Remove walk ${i + 1}`}
                >
                  <Trash2 size={24} />
                </Button>
              </div>

              <div className={styles.exerciseGrid}>
                <div className={styles.field}>
                  <Label
                    htmlFor={`duration-${i}`}
                    className={styles.fieldLabel}
                  >
                    Total time
                  </Label>
                  <DurationField
                    id={`duration-${i}`}
                    value={walk.durationText}
                    onChange={(v) => updateWalk(i, { durationText: v })}
                    placeholder="6:13"
                    invalid={!!err.durationText}
                  />
                  {err.durationText ? (
                    <span className={styles.fieldError}>
                      {err.durationText}
                    </span>
                  ) : (
                    <span className={styles.hint}>
                      mm:ss — use h:mm:ss past an hour
                    </span>
                  )}
                </div>

                <div className={styles.field}>
                  <Label
                    htmlFor={`walk-steps-${i}`}
                    className={styles.fieldLabel}
                  >
                    Steps on this walk (optional)
                  </Label>
                  <NumberField
                    id={`walk-steps-${i}`}
                    value={walk.steps}
                    onChange={(v) => updateWalk(i, { steps: v })}
                    min={0}
                    max={200000}
                    step={100}
                    useGrouping
                  />
                </div>

                <div className={styles.field}>
                  <Label
                    htmlFor={`steps-before-${i}`}
                    className={styles.fieldLabel}
                  >
                    Steps before walk (optional)
                  </Label>
                  <NumberField
                    id={`steps-before-${i}`}
                    value={walk.stepsBefore}
                    onChange={(v) => updateWalk(i, { stepsBefore: v })}
                    min={0}
                    max={200000}
                    step={100}
                    useGrouping
                  />
                </div>

                <div className={styles.field}>
                  <Label
                    htmlFor={`start-time-${i}`}
                    className={styles.fieldLabel}
                  >
                    Started at (optional)
                  </Label>
                  {/* A native time field: on a phone this opens the OS time
                      picker, where a plain text input offers a numeric keypad
                      with no colon. Its value is always 24-hour "HH:MM" even
                      where the device shows AM/PM, so what we store and
                      validate is unchanged. */}
                  <InputText
                    id={`start-time-${i}`}
                    type="time"
                    value={walk.startTime}
                    invalid={!!err.startTime}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      updateWalk(i, { startTime: e.target.value })
                    }
                  />
                  {err.startTime && (
                    <span className={styles.fieldError}>{err.startTime}</span>
                  )}
                </div>
              </div>

              <div className={styles.subsection}>
                <span className={styles.fieldLabel}>
                  Relative to today&apos;s physio
                </span>
                <ToggleButtonGroup
                  value={walk.physioTiming}
                  onValueChange={(e: { value: unknown }) => {
                    const next = (e.value ?? "") as WalkDraft["physioTiming"];
                    updateWalk(i, {
                      physioTiming: next,
                      // "Hours since" means nothing unless the walk came after.
                      hoursSincePhysio:
                        next === "after" ? walk.hoursSincePhysio : null,
                    });
                  }}
                  className={styles.tagGroup}
                >
                  <ToggleButton.Root value="before">
                    <ToggleButton.Indicator>
                      Before physio
                    </ToggleButton.Indicator>
                  </ToggleButton.Root>
                  <ToggleButton.Root value="after">
                    <ToggleButton.Indicator>
                      After physio
                    </ToggleButton.Indicator>
                  </ToggleButton.Root>
                </ToggleButtonGroup>

                {walk.physioTiming === "after" && (
                  <div className={styles.field}>
                    <Label
                      htmlFor={`hours-since-${i}`}
                      className={styles.fieldLabel}
                    >
                      Hours since physio
                    </Label>
                    <NumberField
                      id={`hours-since-${i}`}
                      value={walk.hoursSincePhysio}
                      onChange={(v) => updateWalk(i, { hoursSincePhysio: v })}
                      min={0}
                      max={24}
                      step={0.5}
                      maxFractionDigits={1}
                      invalid={!!err.hoursSincePhysio}
                    />
                    {err.hoursSincePhysio && (
                      <span className={styles.fieldError}>
                        {err.hoursSincePhysio}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className={styles.subsection}>
                <span className={styles.fieldLabel}>Pain during the walk</span>
                {walk.painPoints.length === 0 && (
                  <p className={styles.hint}>
                    Nothing recorded — leave it empty if the walk was pain-free.
                  </p>
                )}
                {walk.painPoints.map((point, j) => (
                  <div key={j} className={styles.painPointRow}>
                    <div className={styles.field}>
                      <Label
                        htmlFor={`point-minute-${i}-${j}`}
                        className={styles.fieldLabel}
                      >
                        Time in
                      </Label>
                      <DurationField
                        id={`point-minute-${i}-${j}`}
                        value={point.minuteText}
                        onChange={(v) =>
                          updatePainPoint(i, j, { minuteText: v })
                        }
                        placeholder="4:36"
                        invalid={!!err.painPoints}
                      />
                    </div>
                    <div className={styles.field}>
                      <Label
                        htmlFor={`point-pain-${i}-${j}`}
                        className={styles.fieldLabel}
                      >
                        Pain
                      </Label>
                      <NumberField
                        id={`point-pain-${i}-${j}`}
                        value={point.pain}
                        onChange={(v) => updatePainPoint(i, j, { pain: v })}
                        min={PAIN_SCALE_MIN}
                        max={PAIN_SCALE_MAX}
                        step={PAIN_SCALE_STEP}
                        maxFractionDigits={1}
                        invalid={!!err.painPoints}
                      />
                    </div>
                    <Button
                      size="small"
                      severity="danger"
                      variant="text"
                      iconOnly
                      className={styles.painPointRemove}
                      onClick={() =>
                        updateWalk(i, {
                          painPoints: walk.painPoints.filter((_, k) => k !== j),
                        })
                      }
                      aria-label={`Remove pain reading ${j + 1}`}
                    >
                      <Trash2 size={18} />
                    </Button>
                  </div>
                ))}
                {err.painPoints && (
                  <span className={styles.fieldError}>{err.painPoints}</span>
                )}
                <Button
                  size="small"
                  severity="secondary"
                  onClick={() =>
                    updateWalk(i, {
                      painPoints: [
                        ...walk.painPoints,
                        { ...BLANK_WALK_PAIN_POINT },
                      ],
                    })
                  }
                >
                  + Add pain reading
                </Button>
              </div>

              <div className={styles.subsection}>
                <span className={styles.fieldLabel}>After the walk</span>
                {!walk.showPainAfter && (
                  <p className={styles.hint}>
                    Nothing recorded — add it if the pain carried on afterwards.
                  </p>
                )}
                {walk.showPainAfter && (
                  <div className={styles.painPointRow}>
                    <div className={styles.field}>
                      <Label
                        htmlFor={`pain-after-${i}`}
                        className={styles.fieldLabel}
                      >
                        Pain after
                      </Label>
                      <NumberField
                        id={`pain-after-${i}`}
                        value={walk.painAfter}
                        onChange={(v) => updateWalk(i, { painAfter: v })}
                        min={PAIN_SCALE_MIN}
                        max={PAIN_SCALE_MAX}
                        step={PAIN_SCALE_STEP}
                        maxFractionDigits={1}
                      />
                    </div>
                    <div className={styles.field}>
                      <Label
                        htmlFor={`pain-duration-${i}`}
                        className={styles.fieldLabel}
                      >
                        Lasted (min)
                      </Label>
                      <NumberField
                        id={`pain-duration-${i}`}
                        value={walk.painDurationMinutes}
                        onChange={(v) =>
                          updateWalk(i, { painDurationMinutes: v })
                        }
                        min={0}
                        max={1440}
                        step={5}
                      />
                    </div>
                    <Button
                      size="small"
                      severity="danger"
                      variant="text"
                      iconOnly
                      className={styles.painPointRemove}
                      onClick={() =>
                        updateWalk(i, {
                          showPainAfter: false,
                          painAfter: null,
                          painDurationMinutes: null,
                        })
                      }
                      aria-label="Remove pain after the walk"
                    >
                      <Trash2 size={18} />
                    </Button>
                  </div>
                )}
                {!walk.showPainAfter && (
                  <Button
                    size="small"
                    severity="secondary"
                    onClick={() => updateWalk(i, { showPainAfter: true })}
                  >
                    + Add pain after walk
                  </Button>
                )}
              </div>

              <div className={styles.field}>
                <Label
                  htmlFor={`walk-notes-${i}`}
                  className={styles.fieldLabel}
                >
                  Notes
                </Label>
                <Textarea
                  id={`walk-notes-${i}`}
                  rows={2}
                  placeholder="e.g. flat footpath, new shoes"
                  value={walk.notes}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                    updateWalk(i, { notes: e.target.value })
                  }
                />
              </div>
            </div>
          );
        })}

        <Button size="small" severity="secondary" onClick={addWalk}>
          + Add walk
        </Button>
      </section>

      <div className={styles.actions}>
        <Button
          onClick={submit}
          disabled={isPending}
          fluid
          size="large"
          severity="contrast"
        >
          {isPending ? (
            <>
              <ButtonSpinner />
              Saving…
            </>
          ) : (
            "Save"
          )}
        </Button>
        {result && !result.ok && (
          <Message.Root severity="error" size="small">
            <Message.Content>
              <Message.Text>{result.errors.join(" · ")}</Message.Text>
            </Message.Content>
          </Message.Root>
        )}
      </div>
    </div>
  );
}
