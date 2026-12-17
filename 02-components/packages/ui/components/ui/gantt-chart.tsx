'use client';

import { cn, formatDate } from '@tier0/utils';
import * as React from 'react';

export type GanttBarTone = 'running' | 'done' | 'changeover' | 'standby' | 'delayed' | 'fault' | 'unknown';

export interface GanttBar {
  id: string;
  label: string;
  startMs: number;
  endMs: number;
  tone?: GanttBarTone;
  plannedStartMs?: number;
  plannedEndMs?: number;
  delayed?: boolean;
  progress?: number;
  tooltip?: string;
}

export interface GanttMilestone {
  id: string;
  label: string;
  atMs: number;
  tone?: 'accent' | 'error' | 'warning' | 'info';
}

export interface GanttObservationPoint {
  id: string;
  atMs: number;
  label?: string;
  tone?: GanttBarTone;
}

export interface GanttLane {
  id: string;
  label: string;
  subtitle?: string;
  metricText?: string;
  bars: readonly GanttBar[];
  milestones?: readonly GanttMilestone[];
  observations?: readonly GanttObservationPoint[];
}

export interface GanttTick {
  atMs: number;
  label: string;
}

export interface GanttChartProps extends Omit<React.ComponentProps<'div'>, 'onSelect'> {
  lanes: readonly GanttLane[];
  windowStartMs: number;
  windowEndMs: number;
  nowMs?: number;
  nowLabel?: string;
  ticks?: readonly GanttTick[];
  compact?: boolean;
  /** bars: 排程甘特条（条内显示工单标签）；status-strip: 状态区间细色带（独立图例 + 12px 细带 + 居中 2px 选中竖线）。 */
  variant?: 'bars' | 'status-strip';
  selectedBarId?: string;
  onBarSelect?: (bar: GanttBar, lane: GanttLane) => void;
  endpointLabels?: { start: string; end: string };
}

const BAR_TONE_CLASS: Record<GanttBarTone, string> = {
  running: 'bg-[#DCF3A0] text-text border-[#ADCD66] dark:bg-[#485F26] dark:text-[#ECF7CD] dark:border-[#77994C]',
  done: 'bg-success-tertiary text-success border-success-secondary dark:bg-success/20 dark:border-success/40',
  changeover: 'bg-blue-tertiary text-blue-color border-blue-secondary dark:bg-blue-color/20 dark:border-blue-color/40',
  standby: 'bg-bg-accent text-text-secondary border-border',
  delayed: 'bg-warning-accent text-amber-color border-warning-secondary dark:bg-warning/20 dark:border-warning/40',
  fault: 'bg-error-tertiary text-error border-error-secondary dark:bg-error/20 dark:border-error/40',
  unknown: 'text-text-tertiary border-border border-dashed',
};

const STATUS_STRIP_FILL_CLASS: Record<GanttBarTone, string> = {
  running: 'bg-[#DCF3A0] border-0 dark:bg-[#91B84F] dark:text-[#ECF7CD]',
  done: 'bg-success-secondary dark:bg-[#57A985]',
  changeover: 'bg-blue-secondary dark:bg-[#5488C0]',
  standby: 'bg-border-strong/80 dark:bg-[#879199]',
  delayed: 'bg-warning-secondary dark:bg-warning/55',
  fault: 'bg-error-secondary dark:bg-error/55',
  unknown: 'bg-bg-secondary',
};

const STATUS_STRIP_LINE_CLASS: Record<GanttBarTone, string> = {
  running: 'bg-highlight-deep dark:bg-theme-highlight',
  done: 'bg-success',
  changeover: 'bg-blue-color',
  standby: 'bg-text-tertiary',
  delayed: 'bg-amber-color',
  fault: 'bg-error',
  unknown: 'bg-text-tertiary',
};

const MILESTONE_TONE_CLASS = {
  accent: 'bg-theme-highlight border-highlight-border',
  error: 'bg-error border-error-secondary',
  warning: 'bg-warning border-warning-secondary',
  info: 'bg-blue-color border-blue-secondary',
} as const;

const UNKNOWN_STRIPE_STYLE: React.CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(-45deg, var(--tier0-bg-secondary), var(--tier0-bg-secondary) 4px, var(--tier0-bg-tertiary) 4px, var(--tier0-bg-tertiary) 8px)',
};

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function positionOf(atMs: number, startMs: number, spanMs: number): number {
  if (spanMs <= 0) return 0;
  return clampPercent(((atMs - startMs) / spanMs) * 100);
}

function GanttChart({
  lanes,
  windowStartMs,
  windowEndMs,
  nowMs,
  nowLabel,
  ticks,
  compact = false,
  variant = 'bars',
  selectedBarId,
  onBarSelect,
  endpointLabels,
  className,
  ...props
}: GanttChartProps) {
  const rawSpanMs = windowEndMs - windowStartMs;
  const spanMs = Math.max(1, rawSpanMs);
  const isShortWindow = rawSpanMs < 180_000;
  const sameDay = formatDate(windowStartMs, 'YYYY-MM-DD') === formatDate(windowEndMs, 'YYYY-MM-DD');
  const endpointPattern = isShortWindow ? `${sameDay ? '' : 'MM-DD '}HH:mm:ss.SSS` : 'MM-DD HH:mm';
  const resolvedEndpoints =
    endpointLabels ??
    (typeof document !== 'undefined' && document.documentElement.lang?.toLowerCase().startsWith('zh')
      ? { start: '开始', end: '结束' }
      : { start: 'Start', end: 'End' });
  const nowPercent =
    nowMs !== undefined && Number.isFinite(nowMs) && nowMs >= windowStartMs && nowMs <= windowEndMs
      ? positionOf(nowMs, windowStartMs, spanMs)
      : undefined;
  const hasMetrics = lanes.some((lane) => Boolean(lane.metricText));
  const isStatusStrip = variant === 'status-strip';

  const legendItems = React.useMemo(() => {
    if (!isStatusStrip) return [];
    const seen = new Map<string, GanttBarTone>();
    for (const lane of lanes) {
      for (const bar of lane.bars) {
        if (!seen.has(bar.label)) {
          seen.set(bar.label, bar.delayed ? 'delayed' : (bar.tone ?? 'running'));
        }
      }
    }
    return [...seen.entries()].map(([label, tone]) => ({ label, tone }));
  }, [isStatusStrip, lanes]);

  return (
    <div
      data-slot="gantt-chart"
      data-short-window={isShortWindow ? 'true' : undefined}
      data-gantt-variant={variant}
      className={cn('@container flex min-w-0 flex-col gap-2', className)}
      {...props}
    >
      {isStatusStrip && legendItems.length > 0 ? (
        <div
          data-gantt-legend="true"
          className="text-text-secondary flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
        >
          {legendItems.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn('inline-block size-2 rounded-full', STATUS_STRIP_LINE_CLASS[item.tone])}
              />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
      ) : null}
      <div
        className={cn(
          'grid min-w-0 items-center gap-x-2 gap-y-1.5',
          hasMetrics
            ? 'grid-cols-[minmax(58px,76px)_minmax(0,1fr)_auto] @[360px]:grid-cols-[minmax(84px,120px)_minmax(0,1fr)_auto]'
            : 'grid-cols-[minmax(58px,76px)_minmax(0,1fr)] @[360px]:grid-cols-[minmax(84px,120px)_minmax(0,1fr)]'
        )}
      >
        {ticks && ticks.length > 0 ? (
          <div data-gantt-scale="" className="col-span-full hidden grid-cols-subgrid items-center @[321px]:grid">
            <span aria-hidden="true" />
            <div className="@container relative h-4 min-w-0">
              {ticks.map((tick, index) => {
                const left = positionOf(tick.atMs, windowStartMs, spanMs);
                const isEdge = index === 0 || index === ticks.length - 1;
                const alignClass =
                  index === 0 ? 'translate-x-0' : index === ticks.length - 1 ? '-translate-x-full' : '-translate-x-1/2';
                return (
                  <span
                    key={`${tick.atMs}-${index}`}
                    style={{ left: `${left}%` }}
                    className={cn(
                      'text-text-tertiary absolute top-0 font-mono text-[10px] leading-4 whitespace-nowrap tabular-nums',
                      !isEdge && 'hidden @[380px]:inline',
                      alignClass
                    )}
                  >
                    {tick.label}
                  </span>
                );
              })}
            </div>
            {hasMetrics ? <span aria-hidden="true" /> : null}
          </div>
        ) : null}

        {lanes.map((lane) => (
          <div key={lane.id} data-gantt-lane={lane.id} className="col-span-full grid grid-cols-subgrid items-center">
            <div className="min-w-0">
              <div className="text-text truncate text-xs leading-4 font-medium whitespace-nowrap" title={lane.label}>
                {lane.label}
              </div>
              {!compact && lane.subtitle ? (
                <div
                  className="text-text-tertiary truncate text-[10px] leading-3.5 whitespace-nowrap"
                  title={lane.subtitle}
                >
                  {lane.subtitle}
                </div>
              ) : null}
            </div>

            <div
              className={cn(
                'relative min-w-0',
                isStatusStrip
                  ? 'flex h-4 items-center overflow-visible'
                  : cn('border-border bg-bg-tertiary overflow-hidden rounded-md border', compact ? 'h-6' : 'h-7')
              )}
            >
              {isStatusStrip ? (
                <div
                  aria-hidden="true"
                  className="bg-bg-tertiary pointer-events-none absolute inset-x-0 top-0.5 bottom-0.5 rounded-[3px]"
                />
              ) : null}
              {/* 计划区间幽灵底框（当计划 vs 实际同时存在时显示） */}
              {!isStatusStrip &&
                lane.bars.map((bar) => {
                  if (
                    bar.plannedStartMs === undefined ||
                    bar.plannedEndMs === undefined ||
                    bar.plannedEndMs <= bar.plannedStartMs
                  ) {
                    return null;
                  }
                  const left = positionOf(bar.plannedStartMs, windowStartMs, spanMs);
                  const right = positionOf(bar.plannedEndMs, windowStartMs, spanMs);
                  const width = Math.max(1.5, right - left);
                  return (
                    <div
                      key={`${bar.id}-planned`}
                      aria-hidden="true"
                      style={{ left: `${left}%`, width: `${width}%` }}
                      className="border-text-tertiary/60 bg-bg/20 pointer-events-none absolute top-0.5 bottom-0.5 rounded-sm border border-dashed"
                    />
                  );
                })}

              {/* 真实区间条 */}
              {lane.bars.map((bar) => {
                if (bar.endMs <= bar.startMs) return null;
                const left = positionOf(bar.startMs, windowStartMs, spanMs);
                const right = positionOf(bar.endMs, windowStartMs, spanMs);
                const width = Math.max(2, right - left);
                const tone: GanttBarTone = bar.delayed ? 'delayed' : (bar.tone ?? 'running');
                const interactive = Boolean(onBarSelect);
                const isSelected = interactive && selectedBarId === bar.id;
                const Element = interactive ? 'button' : 'div';
                if (isStatusStrip) {
                  return (
                    <Element
                      key={bar.id}
                      type={interactive ? 'button' : undefined}
                      aria-pressed={interactive ? isSelected : undefined}
                      aria-label={bar.tooltip ?? bar.label}
                      data-gantt-bar={bar.id}
                      data-gantt-tone={tone}
                      title={bar.tooltip ?? bar.label}
                      onClick={interactive ? () => onBarSelect?.(bar, lane) : undefined}
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        ...(tone === 'unknown' ? UNKNOWN_STRIPE_STYLE : undefined),
                      }}
                      className={cn(
                        'focus-visible:outline-theme-highlight absolute top-0.5 bottom-0.5 transition-opacity first:rounded-l-[3px] last:rounded-r-[3px] focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-1',
                        tone !== 'running' && 'border-bg/70 border-r last:border-r-0',
                        STATUS_STRIP_FILL_CLASS[tone],
                        interactive && 'cursor-pointer hover:opacity-90'
                      )}
                    >
                      {isSelected ? (
                        <span
                          aria-hidden="true"
                          data-gantt-selected-line="true"
                          className={cn(
                            'pointer-events-none absolute -top-0.5 -bottom-0.5 left-1/2 z-10 w-[2px] -translate-x-1/2 rounded-full',
                            STATUS_STRIP_LINE_CLASS[tone]
                          )}
                        />
                      ) : null}
                    </Element>
                  );
                }
                return (
                  <Element
                    key={bar.id}
                    type={interactive ? 'button' : undefined}
                    aria-pressed={interactive ? isSelected : undefined}
                    data-gantt-bar={bar.id}
                    data-gantt-tone={tone}
                    title={bar.tooltip ?? bar.label}
                    onClick={interactive ? () => onBarSelect?.(bar, lane) : undefined}
                    style={{
                      left: `${left}%`,
                      width: `${width}%`,
                      ...(tone === 'unknown' ? UNKNOWN_STRIPE_STYLE : undefined),
                    }}
                    className={cn(
                      'absolute top-1 bottom-1 flex items-center overflow-hidden rounded-sm border px-1.5 text-left text-[10px] leading-none font-semibold whitespace-nowrap transition-opacity',
                      BAR_TONE_CLASS[tone],
                      interactive && 'cursor-pointer hover:opacity-90',
                      isSelected && 'ring-theme-highlight ring-2'
                    )}
                  >
                    <span className="min-w-0 truncate">{bar.label}</span>
                  </Element>
                );
              })}

              {/* 无真实区间时降级为离散观察点，绝不外推时长 */}
              {lane.observations?.map((obs) => {
                const left = positionOf(obs.atMs, windowStartMs, spanMs);
                const tone = obs.tone ?? 'unknown';
                return (
                  <span
                    key={obs.id}
                    data-gantt-observation={obs.id}
                    title={obs.label}
                    style={{ left: `${left}%` }}
                    className={cn(
                      'absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border',
                      BAR_TONE_CLASS[tone]
                    )}
                  />
                );
              })}

              {/* 里程碑菱形标记（定位在轨道顶部边缘，避免遮挡条内文字） */}
              {lane.milestones?.map((milestone) => {
                const left = positionOf(milestone.atMs, windowStartMs, spanMs);
                const tone = milestone.tone ?? 'accent';
                return (
                  <span
                    key={milestone.id}
                    data-gantt-milestone={milestone.id}
                    title={milestone.label}
                    style={{ left: `${left}%` }}
                    className={cn(
                      'absolute top-0.5 z-10 size-2 -translate-x-1/2 rotate-45 border',
                      MILESTONE_TONE_CLASS[tone]
                    )}
                  />
                );
              })}

              {/* 当前时刻参考线 */}
              {nowPercent !== undefined ? (
                <span
                  data-gantt-now="true"
                  title={nowLabel}
                  style={{ left: `${nowPercent}%` }}
                  className="bg-error pointer-events-none absolute top-0 bottom-0 w-0.5 -translate-x-1/2"
                />
              ) : null}
            </div>

            {hasMetrics ? (
              <span className="text-text shrink-0 text-right font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums">
                {lane.metricText ?? ''}
              </span>
            ) : null}
          </div>
        ))}
      </div>
      {ticks && ticks.length > 0 ? (
        <div className="gantt-endpoints text-text-secondary order-2 grid gap-[3px] text-[12px] leading-[1.45] @[321px]:hidden">
          {(
            [
              [resolvedEndpoints.start, windowStartMs],
              [resolvedEndpoints.end, windowEndMs],
            ] as const
          ).map(([label, atMs]) => (
            <div key={label} className="flex items-baseline gap-2">
              <span>{label}</span>
              <time className="text-text tabular-nums">{formatDate(atMs, endpointPattern)}</time>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export { GanttChart };
