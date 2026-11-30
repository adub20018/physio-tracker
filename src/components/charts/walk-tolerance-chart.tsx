// Walking tolerance — one bar per walk, read as an interval rather than a point.
//
// Bar height is the walk's full length. It splits where pain started, so the
// lower segment is the pain-free stretch and the upper one is how long the walk
// carried on afterwards, coloured by the worst pain reached. A walk that never
// hurt is a single solid bar: the limit was not found, rather than found at the
// end. A single dot per walk could show only one of those three things.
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

// Peak pain reuses the app-wide severity palette, so a red-topped bar here
// means the same thing as a red cell on the calendar.
const SEVERITY_COLOR: Record<PainSeverity, string> = {
  none: "var(--pain-none)",
  mild: "var(--pain-mild)",
  elevated: "var(--pain-elevated)",
  flare: "var(--pain-flare)",
};

const PAIN_FREE_COLOR = "var(--pain-none)";

type WalkBar = {
  // Sequential slot, so two walks on one day each get their own bar.
  x: number;
  painFreeMinutes: number;
  // 0 for a walk that never hurt, which draws no upper segment at all.
  painfulMinutes: number;
  severity: PainSeverity;
  point: WalkTolerancePoint;
};

function WalkTooltipContent({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: WalkBar }[];
}) {
  const bar = active ? payload?.[0]?.payload : undefined;
  if (!bar) return null;
  const { point } = bar;
  return (
    <div style={TOOLTIP_STYLE}>
      <div style={{ color: "var(--muted)", marginBottom: 4 }}>
        {point.date}
        {point.startTime && ` · ${point.startTime}`}
      </div>
      <div>Walked {formatDurationMinutes(point.durationMinutes)}</div>
      <div>
        {point.tolerance.atLeast
          ? "No pain the whole way"
          : `Pain from ${formatDurationMinutes(point.tolerance.minutes)}`}
      </div>
      {point.peakPain != null && (
        <div style={{ color: SEVERITY_COLOR[bar.severity] }}>
          Peak {point.peakPain}/10
        </div>
      )}
      {point.steps != null && (
        <div style={{ color: "var(--muted)" }}>
          {point.steps.toLocaleString()} steps
        </div>
      )}
    </div>
  );
}

export function WalkToleranceChart({
  points,
  flareThreshold,
  fillHeight = false,
  compact = false,
  hideLegend = false,
}: {
  points: WalkTolerancePoint[];
  // Account → Preferences; decides where a peak counts as a flare.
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

  const bars: WalkBar[] = points.map((point, x) => ({
    x,
    painFreeMinutes: point.tolerance.minutes,
    painfulMinutes: point.tolerance.atLeast
      ? 0
      : Math.max(0, point.durationMinutes - point.tolerance.minutes),
    severity:
      point.peakPain == null
        ? "none"
        : painSeverity(point.peakPain, flareThreshold),
    point,
  }));

  const maxMinutes = Math.max(...points.map((p) => p.durationMinutes));
  const yMax = roundUpTo(Math.max(maxMinutes * 1.1, 5), 5);
  const tickStep = yMax <= 20 ? 5 : 10;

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
        </div>
      )}
      <ResponsiveContainer
        ref={containerRef}
        width="100%"
        height={fillHeight ? "100%" : 260}
        className={fillHeight ? styles.fillChart : undefined}
      >
        <BarChart
          data={bars}
          onClick={onChartClick}
          onTouchStart={onChartClick}
          onMouseDown={onChartClick}
          accessibilityLayer={false}
          margin={{ top: 6, right: 12, bottom: 0, left: -18 }}
        >
          <CartesianGrid stroke={CHART_CHROME.grid} vertical={false} />
          <XAxis
            dataKey="x"
            // Category, not number: a numeric axis gives a BarChart no band to
            // draw into and the bars silently don't render. Each walk is its
            // own slot, so two on a day stay separate; the tick still shows the
            // date they belong to.
            tickFormatter={(value: number) =>
              bars[value] ? shortDate(bars[value].point.date) : ""
            }
            tick={CHART_CHROME.tick}
            axisLine={{ stroke: CHART_CHROME.axisLine }}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            {...CHART_Y_AXIS}
            domain={[0, yMax]}
            ticks={stepTicks(yMax, tickStep)}
            interval={compact ? "preserveStart" : 0}
            tickFormatter={(value: number) => `${value}m`}
          />
          <Tooltip
            content={<WalkTooltipContent />}
            cursor={{ fill: "rgba(255, 255, 255, 0.04)" }}
            active={tooltipSuppressed ? false : undefined}
          />
          <Bar
            dataKey="painFreeMinutes"
            stackId="walk"
            fill={PAIN_FREE_COLOR}
            fillOpacity={0.75}
            isAnimationActive={!compact}
            animationBegin={0}
            animationDuration={300}
            animationEasing="linear"
          />
          <Bar
            dataKey="painfulMinutes"
            stackId="walk"
            isAnimationActive={!compact}
            animationBegin={0}
            animationDuration={300}
            animationEasing="linear"
          >
            {/* Per-bar colour: the stretch after onset carries the peak. */}
            {bars.map((bar) => (
              <Cell key={bar.x} fill={SEVERITY_COLOR[bar.severity]} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
