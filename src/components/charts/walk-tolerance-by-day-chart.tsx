// Walking tolerance grouped by day — the same bars as walk-tolerance-chart,
// but every walk from one day sits inside that day's column.
//
// Logging two walks a day makes the flat version misleading: a short
// post-physio walk lands beside a long morning one as an equal, separate bar,
// reading as a bad day rather than a different kind of walk. Sharing a column
// says "these two belong together", and the leftmost sub-bar is always that
// day's first walk, so position carries meaning too.
"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
      <EmptyState message="No walks logged yet" height={260} fill={fillHeight} />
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
          // Walks within a day nearly touch; days stay clearly apart.
          barGap={1}
          barCategoryGap="28%"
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
            content={
              <DayTooltipContent walksByDate={walksByDate} />
            }
            cursor={{ fill: "rgba(255, 255, 255, 0.04)" }}
            active={tooltipSuppressed ? false : undefined}
          />
          {/* One stackId per walk slot: same id stacks, different ids sit side
              by side — which is what puts a day's walks in one column. */}
          {slots.map((slot) => [
            <Bar
              key={freeKey(slot)}
              dataKey={freeKey(slot)}
              stackId={`walk-${slot}`}
              fill={PAIN_FREE_COLOR}
              fillOpacity={0.75}
              isAnimationActive={!compact}
              animationBegin={0}
              animationDuration={300}
              animationEasing="linear"
            />,
            <Bar
              key={painKey(slot)}
              dataKey={painKey(slot)}
              stackId={`walk-${slot}`}
              isAnimationActive={!compact}
              animationBegin={0}
              animationDuration={300}
              animationEasing="linear"
            >
              {rows.map((row) => (
                <Cell
                  key={row.date}
                  fill={SEVERITY_COLOR[severityAt(row.date, slot)]}
                  fillOpacity={0.85}
                />
              ))}
            </Bar>,
          ])}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
