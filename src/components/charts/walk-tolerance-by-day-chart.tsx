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
import {
  PainBandRects,
  SEVERITY_COLOR,
  type BarShapeProps,
} from "./walk-pain-bands";
import { WalkPainProgression } from "./walk-pain-progression";
import { formatDurationMinutes } from "@/lib/duration";
import { EmptyState } from "@/components/ui/shared/empty-state";
import { roundUpTo, stepTicks } from "./axis-scale";
import { useChartTooltipSuppression } from "./use-chart-tooltip-suppression";
import styles from "./charts.module.css";

const PAIN_FREE_COLOR = SEVERITY_COLOR.none;

// Gap between walks inside one day's column, in pixels.
const WALK_GAP = 2;


// Recharts needs one flat row per category, so each walk slot becomes its own
// pair of keys. Missing slots stay undefined and simply aren't drawn.
interface DayRow {
  date: string;
  [key: string]: string | number | undefined;
}

const slotKey = (slot: number) => `walk${slot}`;

function DayTooltipContent({
  active,
  payload,
  walksByDate,
  flareThreshold,
}: {
  active?: boolean;
  payload?: { payload?: DayRow }[];
  walksByDate: Map<string, WalkTolerancePoint[]>;
  flareThreshold: number;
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
          <WalkPainProgression
            bands={walk.painBands}
            flareThreshold={flareThreshold}
          />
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

// Draws one walk at the width that day's column deserves, divided into its
// pain bands. Recharts lays the slots out evenly, so the column's left edge
// and full width are recovered from this slot's own x/width, then re-divided
// by the number of walks actually logged that day.
function makeWalkShape(
  slot: number,
  slotCount: number,
  walksFor: (date: string) => WalkTolerancePoint[],
  flareThreshold: number,
) {
  function WalkShape({ x, y, width, height, payload }: BarShapeProps & {
    payload?: DayRow;
  }) {
    if (x == null || y == null || !width || !height || height <= 0)
      return <g />;
    const date = payload?.date;
    if (typeof date !== "string") return <g />;

    const walks = walksFor(date);
    const walk = walks[slot];
    // This day has no walk in this slot — draw nothing rather than a sliver.
    if (!walk) return <g />;

    const columnLeft = x - slot * (width + WALK_GAP);
    const columnWidth = slotCount * width + (slotCount - 1) * WALK_GAP;
    const barWidth =
      (columnWidth - (walks.length - 1) * WALK_GAP) / walks.length;

    return (
      <PainBandRects
        x={columnLeft + slot * (barWidth + WALK_GAP)}
        y={y}
        width={barWidth}
        height={height}
        durationMinutes={walk.durationMinutes}
        bands={walk.painBands}
        flareThreshold={flareThreshold}
      />
    );
  }
  return WalkShape;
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
        // Undefined rather than 0: a day with one walk should leave its
        // second slot empty, not draw a flat bar there.
        row[slotKey(slot)] = walk?.durationMinutes;
      }
      return row;
    });

  const maxMinutes = Math.max(...points.map((p) => p.durationMinutes));
  const yMax = roundUpTo(Math.max(maxMinutes * 1.1, 5), 5);

  const walksFor = (date: string) => walksByDate.get(date) ?? [];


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
            Pain level, from mild to flare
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
            content={
              <DayTooltipContent
                walksByDate={walksByDate}
                flareThreshold={flareThreshold}
              />
            }
            cursor={{ fill: "rgba(255, 255, 255, 0.04)" }}
            active={tooltipSuppressed ? false : undefined}
          />
          {/* One stackId per walk slot: same id stacks the pain-free and
              painful halves of a walk, different ids sit side by side. The
              custom shape then widens each to fill the column when that day
              logged fewer walks than the busiest one. */}
          {/* One bar per walk slot; its shape paints that walk's bands. */}
          {slots.map((slot) => (
            <Bar
              key={slotKey(slot)}
              dataKey={slotKey(slot)}
              shape={makeWalkShape(
                slot,
                slots.length,
                walksFor,
                flareThreshold,
              )}
              isAnimationActive={!compact}
              animationBegin={0}
              animationDuration={300}
              animationEasing="linear"
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
