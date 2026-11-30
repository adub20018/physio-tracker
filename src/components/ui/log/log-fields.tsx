// Shared field building blocks for the /log flow, reused by every section
// form instead of each reimplementing the same PrimeReact wiring.
"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@primereact/ui/button";
import { InputText } from "@primereact/ui/inputtext";
import { InputNumber } from "@primereact/ui/inputnumber";
import { DatePicker } from "@primereact/ui/datepicker";
import { AutoComplete } from "@primereact/ui/autocomplete";
import type {
  AutoCompleteInputValueChangeEvent,
  AutoCompleteValueChangeEvent,
} from "@primereact/types/primitive/autocomplete";
import { ToggleButton } from "@primereact/ui/togglebutton";
import { ToggleButtonGroup } from "@primereact/ui/togglebuttongroup";
import { Calendar } from "@primeicons/react/calendar";
import { ChevronUp } from "@primeicons/react/chevron-up";
import { ChevronDown } from "@primeicons/react/chevron-down";
import { ChevronLeft } from "@primeicons/react/chevron-left";
import { ChevronRight } from "@primeicons/react/chevron-right";
import type { InputNumberRootValueChangeEvent } from "@primereact/types/primitive/inputnumber";
import {
  PAIN_SCALE_MAX,
  PAIN_SCALE_MIN,
  PAIN_SCALE_STEP,
} from "@/domain/constants";
import { addDays } from "@/domain/lag";
import { Slider } from "@primereact/ui/slider";
import styles from "./log-shared.module.css";

// One exercise row in the Physio form. Numeric fields are number|null —
// PrimeReact's InputNumber natively supports an empty (null) state.
export type ExerciseDraft = {
  exerciseName: string;
  sets: number | null;
  durationOrReps: number | null;
  unit: "seconds" | "reps";
  intensityMin: number | null;
  intensityMax: number | null;
  notes: string;
};

// Empty exercise row used by the "Add exercise" button.
export const BLANK_EXERCISE: ExerciseDraft = {
  exerciseName: "",
  sets: 4,
  durationOrReps: 30,
  unit: "seconds",
  intensityMin: null,
  intensityMax: null,
  notes: "",
};

// Durations are held as the raw text the user typed so a half-finished "6:" is
// not destroyed mid-keystroke; parsed to decimal minutes on submit.
export type WalkPainPointDraft = {
  minuteText: string;
  pain: number | null;
};

// One walk row in the Walks form. Numeric fields are number|null so
// InputNumber's empty state round-trips.
export type WalkDraft = {
  startTime: string;
  durationText: string;
  steps: number | null;
  stepsBefore: number | null;
  physioTiming: "before" | "after" | "";
  hoursSincePhysio: number | null;
  painAfter: number | null;
  painDurationMinutes: number | null;
  // Whether the "after the walk" fields are open. UI state, but it lives on the
  // draft so adding or removing a walk cannot mismatch it with the row.
  showPainAfter: boolean;
  notes: string;
  painPoints: WalkPainPointDraft[];
};

export const BLANK_WALK: WalkDraft = {
  startTime: "",
  durationText: "",
  steps: null,
  stepsBefore: null,
  physioTiming: "",
  hoursSincePhysio: null,
  painAfter: null,
  painDurationMinutes: null,
  showPainAfter: false,
  notes: "",
  painPoints: [],
};

export const BLANK_WALK_PAIN_POINT: WalkPainPointDraft = {
  minuteText: "",
  pain: null,
};

// Text input for a duration. inputMode is "text" rather than "numeric" so the
// colon is reachable on a phone keyboard; decimals work on the same keyboard.
export function DurationField({
  id,
  value,
  onChange,
  placeholder,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  return (
    <InputText
      id={id}
      value={value}
      placeholder={placeholder}
      inputMode="text"
      invalid={invalid}
      className={styles.input}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
    />
  );
}

// ISO YYYY-MM-DD ↔ local Date, without timezone drift.
export function isoToDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function dateToIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// A single labelled pain slider with its value readout and a clear control.
// null means "not recorded" and renders as an em dash.
export function PainInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <div className={styles.painRow}>
      <div className={styles.painHeader}>
        <span className={styles.fieldLabel}>{label}</span>
        <span className={styles.painValue}>
          {value ?? "—"}
          {value != null && " / 10"}
        </span>
      </div>
      <div className={styles.painControls}>
        <div className={styles.painSlider}>
          <Slider.Root
            min={PAIN_SCALE_MIN}
            max={PAIN_SCALE_MAX}
            step={PAIN_SCALE_STEP}
            value={value ?? 0}
            onValueChange={(e: { value: number | number[] | undefined }) => {
              const v = Array.isArray(e.value) ? e.value[0] : e.value;
              if (v != null) onChange(v);
            }}
          >
            <Slider.Track>
              <Slider.Range />
            </Slider.Track>
            <Slider.Handle aria-label={`${label} pain`} />
          </Slider.Root>
        </div>
        <Button
          size="small"
          severity="secondary"
          variant="text"
          onClick={() => onChange(null)}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}

// Clickable chips (known suggestions + selected custom values) plus an
// "add custom" row — shared by Pain type and Activity fields.
export function TagMultiSelect({
  value,
  options,
  onChange,
  customPlaceholder,
}: {
  value: string[];
  options: readonly string[];
  onChange: (next: string[]) => void;
  customPlaceholder: string;
}) {
  const [draft, setDraft] = useState("");
  const chips = [...options, ...value.filter((v) => !options.includes(v))];

  function addCustom() {
    const trimmed = draft.trim();
    if (trimmed && !value.includes(trimmed)) {
      onChange([...value, trimmed]);
    }
    setDraft("");
  }

  return (
    <div className={styles.tagSelect}>
      <ToggleButtonGroup
        className={styles.tagGroup}
        multiple
        allowEmpty
        value={value}
        onValueChange={(e: { value?: unknown }) =>
          onChange((e.value ?? []) as string[])
        }
      >
        {chips.map((t) => (
          <ToggleButton.Root key={t} value={t}>
            <ToggleButton.Indicator>{t}</ToggleButton.Indicator>
          </ToggleButton.Root>
        ))}
      </ToggleButtonGroup>
      <div className={styles.tagCustomRow}>
        <InputText
          value={draft}
          placeholder={customPlaceholder}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            setDraft(e.target.value)
          }
          onKeyDown={(e: React.KeyboardEvent) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustom();
            }
          }}
          className={styles.input}
        />
        <Button
          size="small"
          severity="secondary"
          variant="outlined"
          onClick={addCustom}
          disabled={draft.trim() === ""}
        >
          Add
        </Button>
      </div>
    </div>
  );
}

// Date stepper: [< prev][date input][next >] pill plus a calendar trigger.
// Only used on the overview page; section pages show a plain date label.
export function LogDatePicker({
  date,
  onChange,
}: {
  date: string;
  onChange: (iso: string) => void;
}) {
  // Stable Date identity per ISO date, to avoid re-triggering the picker's sync.
  const dateValue = useMemo(() => isoToDate(date), [date]);
  // PrimeReact 11.0.0 bug: DatePicker only formats displayed text when `value` actually changes,
  // so it renders blank on mount — render null then swap in the real value to force that transition.
  const [mountedValue, setMountedValue] = useState<Date | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setMountedValue(dateValue), 0);
    return () => clearTimeout(id);
    // Keyed on the resolved date, not just mount — this component can be
    // reused across a soft /log refresh without remounting.
  }, [dateValue]);
  return (
    <DatePicker.Root
      value={mountedValue}
      onValueChange={(e: { value: unknown }) => {
        if (e.value instanceof Date) onChange(dateToIso(e.value));
      }}
      dateFormat="DD, dd MM, yy"
    >
      <div className={styles.dateInputRow}>
        <div className={styles.dateStepGroup}>
          <Button
            className={styles.dateStepButton}
            iconOnly
            variant="outlined"
            severity="secondary"
            size="small"
            aria-label="Previous day"
            onClick={() => onChange(addDays(date, -1))}
          >
            <ChevronLeft size={16} />
          </Button>
          <DatePicker.Input
            as={InputText}
            className={styles.datePickerInput}
            variant="outlined"
            id="log-date"
            readOnly
          />
          <Button
            className={styles.dateStepButton}
            iconOnly
            variant="outlined"
            severity="secondary"
            size="small"
            aria-label="Next day"
            onClick={() => onChange(addDays(date, 1))}
          >
            <ChevronRight size={16} />
          </Button>
        </div>
        <DatePicker.Trigger
          className={styles.datePickerButton}
          as={Button}
          iconOnly
          variant="outlined"
          severity="secondary"
          aria-label="Open calendar"
        >
          <Calendar size={16} />
        </DatePicker.Trigger>
      </div>
      <DatePicker.Portal>
        <DatePicker.Positioner align="start">
          <DatePicker.Popup>
            <DatePicker.Body>
              <DatePicker.Panel>
                <DatePicker.Calendar>
                  <DatePicker.Header>
                    <DatePicker.Prev
                      as={Button}
                      iconOnly
                      variant="text"
                      rounded
                      severity="secondary"
                      size="small"
                    >
                      <ChevronLeft />
                    </DatePicker.Prev>
                    <DatePicker.Title>
                      <DatePicker.SelectMonth />
                      <DatePicker.SelectYear />
                      <DatePicker.Decade />
                    </DatePicker.Title>
                    <DatePicker.Next
                      as={Button}
                      iconOnly
                      variant="text"
                      rounded
                      severity="secondary"
                      size="small"
                    >
                      <ChevronRight />
                    </DatePicker.Next>
                  </DatePicker.Header>
                  <DatePicker.Table>
                    <DatePicker.TableHead />
                    <DatePicker.TableBody />
                    <DatePicker.TableBody view="month" />
                    <DatePicker.TableBody view="year" />
                  </DatePicker.Table>
                </DatePicker.Calendar>
              </DatePicker.Panel>
            </DatePicker.Body>
          </DatePicker.Popup>
        </DatePicker.Positioner>
      </DatePicker.Portal>
    </DatePicker.Root>
  );
}

// PrimeReact AutoComplete composed as a free-text input with a suggestion
// popup filtered from previously logged exercise names.
export function ExerciseNameInput({
  value,
  suggestions,
  onChange,
  invalid,
}: {
  value: string;
  suggestions: string[];
  onChange: (name: string) => void;
  invalid?: boolean;
}) {
  const filtered = suggestions.filter((n) =>
    n.toLowerCase().includes(value.toLowerCase()),
  );
  return (
    <AutoComplete.Root
      options={filtered}
      inputValue={value}
      onInputValueChange={(e: AutoCompleteInputValueChangeEvent) =>
        onChange(e.query ?? "")
      }
      onValueChange={(e: AutoCompleteValueChangeEvent) => {
        if (typeof e.value === "string") onChange(e.value);
      }}
      // invalid={invalid}
      className={styles.input}
    >
      {/* as={InputText}: renders unstyled without this composition. */}
      <AutoComplete.Input
        as={InputText}
        invalid={invalid}
        placeholder="Exercise name"
        aria-label="Exercise name"
      />
      <AutoComplete.Portal>
        <AutoComplete.Positioner>
          <AutoComplete.Popup>
            <AutoComplete.List />
          </AutoComplete.Popup>
        </AutoComplete.Positioner>
      </AutoComplete.Portal>
    </AutoComplete.Root>
  );
}

// One composed PrimeReact InputNumber (input + stacked spinner buttons),
// shared by every numeric field in the flow so the composition lives once.
export function NumberField({
  id,
  value,
  onChange,
  min,
  max,
  step,
  placeholder,
  maxFractionDigits,
  useGrouping,
  invalid,
}: {
  id?: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  maxFractionDigits?: number;
  useGrouping?: boolean;
  invalid?: boolean;
}) {
  return (
    <InputNumber.Root
      value={value}
      onValueChange={(e: InputNumberRootValueChangeEvent) =>
        onChange(e.value ?? null)
      }
      min={min}
      max={max}
      step={step}
      maxFractionDigits={maxFractionDigits}
      useGrouping={useGrouping ?? false}
      invalid={invalid}
      className={styles.input}
    >
      <InputNumber.Input id={id} placeholder={placeholder} />
      <InputNumber.Group>
        <InputNumber.Increment aria-label="Increase">
          <ChevronUp size={12} />
        </InputNumber.Increment>
        <InputNumber.Decrement aria-label="Decrease">
          <ChevronDown size={12} />
        </InputNumber.Decrement>
      </InputNumber.Group>
    </InputNumber.Root>
  );
}
