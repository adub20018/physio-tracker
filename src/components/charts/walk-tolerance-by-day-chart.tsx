// Walking tolerance grouped by day — the same bars as walk-tolerance-chart,
// but every walk from one day sits inside that day's column.
//
// Logging two walks a day makes the flat version misleading: a short
// post-physio walk lands beside a long morning one as an equal, separate bar,
// reading as a bad day rather than a different kind of walk. Sharing a column
// says "these two belong together", and the leftmost sub-bar is always that
// day's first walk, so position carries meaning too.
//
// Every column is the same width whatever it holds: one walk fills it, two
// split it in half. Recharts can't do that on its own — grouped bars divide
// the band by the number of <Bar> components, so every day would reserve a
// slot for a second walk it may not have, leaving thin bars and gaps. Each
// segment is therefore drawn by a custom shape that recomputes x and width
// from that day's own walk count.
"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CHART_CHROME,
  CHART_Y_AXIS,
  TOOLTIP_STYLE,
  shortDate,
} from "./chart-theme";
import type { WalkTolerancePoint } from "@/domain/walks";
import { painSeverity, type PainSeverity } from "@/domain/constants";
import { formatDurationMinutes } from "@/lib/duration";
import { EmptyState } from "@/components/ui/shared/empty-state";
import { roundUpTo, stepTicks } from "./axis-scale";
import { useChartTooltipSuppression } from "./use-chart-tooltip-suppression";
import styles from "./charts.module.css";

const SEVERITY_COLOR: Record<PainSeverity, string> = {
  none: "var(--pain-none)",
  mild: "var(--pain-mild)",
  elevated: "var(--pain-elevated)",
  flare: "var(--pain-flare)",
};

const PAIN_FREE_COLOR = "var(--pain-none)";

// Gap between walks inside one day's column, in pixels.
const WALK_GAP = 2;

// What Recharts hands a custom bar shape. Typed narrowly: only the geometry
// and the row are needed.
type BarShapeProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: DayRow;
};

// Recharts needs one flat row per category, so each walk slot becomes its own
// pair of keys. Missing slots stay undefined and simply aren't drawn.
interface DayRow {
  date: string;
  [key: string]: string | number | undefined;
}

const freeKey = (slot: number) => `walk${slot}Free`;
const painKey = (slot: number) => `walk${slot}Pain`;

function DayTooltipContent({
  active,
  payload,
  walksByDate,
}: {
  active?: boolean;
  payload?: { payload?: DayRow }[];
  walksByDate: Map<string, WalkTolerancePoint[]>;
}) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  const walks = walksByDate.get(row.date) ?? [];
  return (
    <div style={TOOLTIP_STYLE}>
      <div style={{ color: "var(--muted)", marginBottom: 4 }}>
        {row.date}
        {walks.length > 1 && ` · ${walks.length} walks`}
      </div>
      {walks.map((walk, i) => (
        <div key={i} style={{ marginTop: i > 0 ? 6 : 0 }}>
          <div>
            {walks.length > 1 && `${i + 1}. `}
            {formatDurationMinutes(walk.durationMinutes)}
            {walk.startTime && ` at ${walk.startTime}`}
          </div>
          <div style={{ color: "var(--muted)" }}>
            {walk.tolerance.atLeast
              ? "No pain the whole way"
              : `Pain from ${formatDurationMinutes(walk.tolerance.minutes)}`}
            {walk.peakPain != null && ` · peak ${walk.peakPain}/10`}
          </div>
          {walk.hoursSincePhysio != null && (
            <div style={{ color: "var(--faint)" }}>
              {walk.hoursSincePhysio}h after physio
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// Redraws one stacked segment at the width that day's column deserves.
// Recharts lays the slots out evenly, so the band's left edge and full width
// can be recovered from this slot's own x/width, then re-divided by the number
// of walks actually logged that day.
function makeSegmentShape(
  slot: number,
  slotCount: number,
  walkCountFor: (date: string) => number,
  fillFor: (date: string) => string,
  fillOpacity: number,
) {
  function SegmentShape({ x, y, width, height, payload }: BarShapeProps) {
    if (x == null || y == null || !width || !height || height <= 0)
      return <g />;
    const date = payload?.date;
    if (typeof date !== "string") return <g />;

    const walkCount = walkCountFor(date);
    // This day has no walk in this slot — draw nothing rather than a sliver.
    if (slot >= walkCount) return <g />;

    const bandLeft = x - slot * (width + WALK_GAP);
    const bandWidth = slotCount * width + (slotCount - 1) * WALK_GAP;
    const barWidth = (bandWidth - (walkCount - 1) * WALK_GAP) / walkCount;

    return (
      <rect
        x={bandLeft + slot * (barWidth + WALK_GAP)}
        y={y}
        width={barWidth}
        height={height}
        fill={fillFor(date)}
        fillOpacity={fillOpacity}
      />
    );
  }
  return SegmentShape;
}

export function WalkToleranceByDayChart({
  points,
  flareThreshold,
  fillHeight = false,
  compact = false,
  hideLegend = false,
}: {
  points: WalkTolerancePoint[];
  flareThreshold: number;
  fillHeight?: boolean;
  compact?: boolean;
  hideLegend?: boolean;
}) {
  const {
    suppressed: tooltipSuppressed,
    onChartClick,
    containerRef,
  } = useChartTooltipSuppression();

  if (points.length === 0) {
    return (
      <EmptyState
        message="No walks logged yet"
        height={260}
        fill={fillHeight}
      />
    );
  }

  const walksByDate = new Map<string, WalkTolerancePoint[]>();
  for (const point of points) {
    const list = walksByDate.get(point.date) ?? [];
    list.push(point);
    walksByDate.set(point.date, list);
  }
  for (const list of walksByDate.values()) {
    list.sort((a, b) => a.indexInDay - b.indexInDay);
  }

  const maxWalksInADay = Math.max(
    ...[...walksByDate.values()].map((list) => list.length),
  );
  const slots = Array.from({ length: maxWalksInADay }, (_, i) => i);

  const rows: DayRow[] = [...walksByDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, walks]) => {
      const row: DayRow = { date };
      for (const slot of slots) {
        const walk = walks[slot];
        // Undefined rather than 0: a day with one walk should leave its second
        // slot empty, not draw a flat bar there.
        row[freeKey(slot)] = walk?.tolerance.minutes;
        row[painKey(slot)] = walk
          ? walk.tolerance.atLeast
            ? 0
            : Math.max(0, walk.durationMinutes - walk.tolerance.minutes)
          : undefined;
      }
      return row;
    });

  const maxMinutes = Math.max(...points.map((p) => p.durationMinutes));
  const yMax = roundUpTo(Math.max(maxMinutes * 1.1, 5), 5);

  const walkCountFor = (date: string) => walksByDate.get(date)?.length ?? 0;

  const severityAt = (date: string, slot: number): PainSeverity => {
    const walk = walksByDate.get(date)?.[slot];
    if (!walk || walk.peakPain == null) return "none";
    return painSeverity(walk.peakPain, flareThreshold);
  };

  return (
    <div className={fillHeight ? styles.fill : undefined}>
      {!hideLegend && (
        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <span
              className={styles.legendSwatch}
              style={{ background: PAIN_FREE_COLOR }}
            />
            Before pain
          </span>
          <span className={styles.legendItem}>
            <span
              className={styles.legendSwatch}
              style={{ background: SEVERITY_COLOR.mild }}
            />
            <span
              className={styles.legendSwatch}
              style={{ background: SEVERITY_COLOR.elevated }}
            />
            <span
              className={styles.legendSwatch}
              style={{ background: SEVERITY_COLOR.flare }}
            />
            After pain started (colour = peak)
          </span>
          {maxWalksInADay > 1 && (
            <span className={styles.legendItem}>
              Bars in one column are separate walks that day
            </span>
          )}
        </div>
      )}
      <ResponsiveContainer
        ref={containerRef}
        width="100%"
        height={fillHeight ? "100%" : 260}
        className={fillHeight ? styles.fillChart : undefined}
      >
        <BarChart
          data={rows}
          onClick={onChartClick}
          onTouchStart={onChartClick}
          onMouseDown={onChartClick}
          accessibilityLayer={false}
          margin={{ top: 6, right: 12, bottom: 0, left: -18 }}
          // Must match WALK_GAP: the shape maths recovers the band's left edge
          // from this slot's x, which depends on the gap Recharts used.
          barGap={WALK_GAP}
          barCategoryGap="12%"
        >
          <CartesianGrid stroke={CHART_CHROME.grid} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={shortDate}
            tick={CHART_CHROME.tick}
            axisLine={{ stroke: CHART_CHROME.axisLine }}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            {...CHART_Y_AXIS}
            domain={[0, yMax]}
            ticks={stepTicks(yMax, yMax <= 20 ? 5 : 10)}
            interval={compact ? "preserveStart" : 0}
            tickFormatter={(value: number) => `${value}m`}
          />
          <Tooltip
            content={<DayTooltipContent walksByDate={walksByDate} />}
            cursor={{ fill: "rgba(255, 255, 255, 0.04)" }}
            active={tooltipSuppressed ? false : undefined}
          />
          {/* One stackId per walk slot: same id stacks the pain-free and
              painful halves of a walk, different ids sit side by side. The
              custom shape then widens each to fill the column when that day
              logged fewer walks than the busiest one. */}
          {slots.map((slot) => [
            <Bar
              key={freeKey(slot)}
              dataKey={freeKey(slot)}
              stackId={`walk-${slot}`}
              shape={makeSegmentShape(
                slot,
                slots.length,
                walkCountFor,
                () => PAIN_FREE_COLOR,
                0.75,
              )}
              isAnimationActive={!compact}
              animationBegin={0}
              animationDuration={300}
              animationEasing="linear"
            />,
            <Bar
              key={painKey(slot)}
              dataKey={painKey(slot)}
              stackId={`walk-${slot}`}
              shape={makeSegmentShape(
                slot,
                slots.length,
                walkCountFor,
                (date) => SEVERITY_COLOR[severityAt(date, slot)],
                0.85,
              )}
              isAnimationActive={!compact}
              animationBegin={0}
              animationDuration={300}
              animationEasing="linear"
            />,
          ])}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
