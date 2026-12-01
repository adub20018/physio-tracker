// Walking tolerance — one bar per walk, read as an interval rather than a point.
//
// Bar height is the walk's full length, divided into bands at each pain
// reading: each band is coloured by the level recorded at its start, so a walk
// that crept 1 -> 2 -> 3 shows all three rather than its worst throughout. A
// walk that never hurt is a single solid bar — the limit was not found, rather
// than found at the end. A single dot per walk could show none of this.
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
import { painSeverity } from "@/domain/constants";
import {
  PainBandRects,
  SEVERITY_COLOR,
  type BarShapeProps,
} from "./walk-pain-bands";
import { formatDurationMinutes } from "@/lib/duration";
import { EmptyState } from "@/components/ui/shared/empty-state";
import { roundUpTo, stepTicks } from "./axis-scale";
import { useChartTooltipSuppression } from "./use-chart-tooltip-suppression";
import styles from "./charts.module.css";

const PAIN_FREE_COLOR = SEVERITY_COLOR.none;

type WalkBar = {
  // Sequential slot, so two walks on one day each get their own bar.
  x: number;
  // Full length; the shape divides it into bands.
  durationMinutes: number;
  point: WalkTolerancePoint;
};

function WalkTooltipContent({
  active,
  payload,
  flareThreshold,
}: {
  active?: boolean;
  payload?: { payload?: WalkBar }[];
  flareThreshold: number;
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
        <div
          style={{
            color: SEVERITY_COLOR[painSeverity(point.peakPain, flareThreshold)],
          }}
        >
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
    durationMinutes: point.durationMinutes,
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
            content={<WalkTooltipContent flareThreshold={flareThreshold} />}
            cursor={{ fill: "rgba(255, 255, 255, 0.04)" }}
            active={tooltipSuppressed ? false : undefined}
          />
          {/* One bar per walk; the shape paints its bands. */}
          <Bar
            dataKey="durationMinutes"
            shape={(props: BarShapeProps & { payload?: WalkBar }) => {
              const { x, y, width, height, payload } = props;
              if (x == null || y == null || !width || !height || !payload) {
                return <g />;
              }
              return (
                <PainBandRects
                  x={x}
                  y={y}
                  width={width}
                  height={height}
                  durationMinutes={payload.point.durationMinutes}
                  bands={payload.point.painBands}
                  flareThreshold={flareThreshold}
                />
              );
            }}
            isAnimationActive={!compact}
            animationBegin={0}
            animationDuration={300}
            animationEasing="linear"
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
