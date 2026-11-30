// Walking tolerance — minutes before pain started, one dot per walk.
//
// The two series exist because they mean different things. A filled dot is a
// limit that was found: pain began at that minute. A hollow dot is a walk that
// finished without pain, so the real limit is *at least* that far out and was
// never reached. Drawing them identically would read a good day as a bad one.
"use client";

import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CHART_CHROME,
  CHART_Y_AXIS,
  SERIES,
  TOOLTIP_STYLE,
  shortDate,
} from "./chart-theme";
import type { WalkTolerancePoint } from "@/domain/walks";
import { formatDurationMinutes } from "@/lib/duration";
import { EmptyState } from "@/components/ui/shared/empty-state";
import { roundUpTo, stepTicks } from "./axis-scale";
import { useChartTooltipSuppression } from "./use-chart-tooltip-suppression";
import styles from "./charts.module.css";

// Recharts plots numbers; dates become day offsets so two walks on one date
// sit at the same x without the axis collapsing them into one slot.
type PlottedWalk = {
  x: number;
  y: number;
  point: WalkTolerancePoint;
};

function WalkTooltipContent({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: PlottedWalk }[];
}) {
  const plotted = active ? payload?.[0]?.payload : undefined;
  if (!plotted) return null;
  const { point } = plotted;
  return (
    <div style={TOOLTIP_STYLE}>
      <div style={{ color: "var(--muted)", marginBottom: 4 }}>{point.date}</div>
      <div>
        {point.tolerance.atLeast ? "No pain in " : "Pain at "}
        {formatDurationMinutes(point.tolerance.minutes)}
      </div>
      <div style={{ color: "var(--muted)" }}>
        Walked {formatDurationMinutes(point.durationMinutes)}
        {point.steps != null && ` · ${point.steps.toLocaleString()} steps`}
      </div>
      {point.peakPain != null && (
        <div style={{ color: "var(--muted)" }}>Peak {point.peakPain}/10</div>
      )}
    </div>
  );
}

export function WalkToleranceChart({
  points,
  fillHeight = false,
  compact = false,
  hideLegend = false,
}: {
  points: WalkTolerancePoint[];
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

  // One x unit per calendar day from the first walk, so gaps between walking
  // days show as gaps rather than being evenly spaced.
  const dates = [...new Set(points.map((p) => p.date))].sort();
  const firstDate = dates[0];
  const dayOffset = (date: string) =>
    Math.round(
      (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${firstDate}T00:00:00Z`)) /
        86_400_000,
    );

  const plotted: PlottedWalk[] = points.map((point) => ({
    x: dayOffset(point.date),
    y: point.tolerance.minutes,
    point,
  }));
  const reachedPain = plotted.filter((p) => !p.point.tolerance.atLeast);
  const painFree = plotted.filter((p) => p.point.tolerance.atLeast);

  const maxMinutes = Math.max(...plotted.map((p) => p.y));
  const yMax = roundUpTo(Math.max(maxMinutes * 1.15, 5), 5);
  const lastOffset = dayOffset(dates[dates.length - 1]);

  return (
    <div className={fillHeight ? styles.fill : undefined}>
      {!hideLegend && (
        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <span
              className={styles.legendSwatch}
              style={{ background: SERIES.pain, borderRadius: "50%" }}
            />
            Pain started
          </span>
          <span className={styles.legendItem}>
            <span
              className={styles.legendSwatch}
              style={{
                background: "transparent",
                border: `2px solid ${SERIES.rollingAvg}`,
                borderRadius: "50%",
              }}
            />
            No pain (at least this long)
          </span>
        </div>
      )}
      <ResponsiveContainer
        ref={containerRef}
        width="100%"
        height={fillHeight ? "100%" : 260}
        className={fillHeight ? styles.fillChart : undefined}
      >
        <ScatterChart
          margin={{ top: 8, right: 12, bottom: 4, left: -18 }}
          onClick={onChartClick}
          onTouchStart={onChartClick}
          onMouseDown={onChartClick}
          accessibilityLayer={false}
        >
          <CartesianGrid stroke={CHART_CHROME.grid} vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            domain={[0, Math.max(lastOffset, 1)]}
            // Offsets back to dates; the axis is numeric only so two walks on
            // one day can share a position.
            tickFormatter={(value: number) =>
              shortDate(
                new Date(
                  Date.parse(`${firstDate}T00:00:00Z`) + value * 86_400_000,
                )
                  .toISOString()
                  .slice(0, 10),
              )
            }
            tick={CHART_CHROME.tick}
            axisLine={{ stroke: CHART_CHROME.axisLine }}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            {...CHART_Y_AXIS}
            dataKey="y"
            type="number"
            domain={[0, yMax]}
            ticks={stepTicks(yMax, yMax <= 20 ? 5 : 10)}
            interval={compact ? "preserveStart" : 0}
            tickFormatter={(value: number) => `${value}m`}
          />
          <Tooltip
            content={<WalkTooltipContent />}
            cursor={{ stroke: CHART_CHROME.axisLine, strokeDasharray: "3 3" }}
            active={tooltipSuppressed ? false : undefined}
          />
          {/* Hollow first so a filled dot wins any overlap. */}
          <Scatter
            data={painFree}
            fill="transparent"
            stroke={SERIES.rollingAvg}
            strokeWidth={2}
            isAnimationActive={!compact}
            animationDuration={300}
            animationBegin={0}
            animationEasing="linear"
          />
          <Scatter
            data={reachedPain}
            fill={SERIES.pain}
            fillOpacity={0.85}
            isAnimationActive={!compact}
            animationDuration={300}
            animationBegin={0}
            animationEasing="linear"
          />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
