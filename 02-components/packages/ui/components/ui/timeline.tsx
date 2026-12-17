import { cn } from '@tier0/utils';
import * as React from 'react';

export type TimelineTone = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'accent';

export interface TimelineItem {
  id?: string;
  title: string;
  timestamp: string;
  operator?: string;
  detail?: string;
  badge?: string;
  tone?: TimelineTone;
}

export interface TimelineProps extends React.ComponentProps<'ol'> {
  items: readonly TimelineItem[];
  compact?: boolean;
}

const DOT_CLASS: Record<TimelineTone, string> = {
  success: 'bg-success border-success-secondary',
  warning: 'bg-warning border-warning-secondary',
  error: 'bg-error border-error-secondary',
  info: 'bg-blue-color border-blue-secondary',
  accent: 'bg-theme-highlight border-highlight-border',
  neutral: 'bg-text-tertiary border-border',
};

const BADGE_CLASS: Record<TimelineTone, string> = {
  success: 'bg-success-tertiary text-success border-success-secondary dark:bg-success/15 dark:border-success/35',
  warning: 'bg-warning-accent text-amber-color border-warning-secondary dark:bg-warning/15 dark:border-warning/35',
  error: 'bg-error-tertiary text-error border-error-secondary dark:bg-error/15 dark:border-error/35',
  info: 'bg-blue-tertiary text-blue-color border-blue-secondary dark:bg-blue-color/15 dark:border-blue-color/35',
  accent:
    'bg-highlight-bg-accent text-highlight-text-deep border-highlight-border dark:bg-theme-highlight/15 dark:border-theme-highlight/40 dark:text-theme-highlight',
  neutral: 'bg-bg-accent text-text-secondary border-border',
};

function Timeline({ items, compact = false, className, ...props }: TimelineProps) {
  return (
    <ol data-slot="timeline" className={cn('m-0 flex min-w-0 list-none flex-col p-0', className)} {...props}>
      {items.map((item, index) => {
        const tone = item.tone ?? 'neutral';
        const isLast = index === items.length - 1;
        return (
          <li
            key={item.id ?? String(index)}
            data-timeline-tone={tone}
            className={cn('relative flex min-w-0 gap-3', isLast ? 'pb-0' : compact ? 'pb-2.5' : 'pb-3.5')}
          >
            <div className="flex shrink-0 flex-col items-center pt-1">
              <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full border', DOT_CLASS[tone])} />
              {!isLast && <span aria-hidden="true" className="bg-border mt-1 w-px flex-1" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="text-text min-w-0 truncate text-xs leading-5 font-medium" title={item.title}>
                    {item.title}
                  </span>
                  {item.badge ? (
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] leading-none font-medium whitespace-nowrap',
                        BADGE_CLASS[tone]
                      )}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <time
                  dateTime={item.timestamp}
                  className="text-text-tertiary shrink-0 font-mono text-[11px] leading-5 whitespace-nowrap tabular-nums"
                >
                  {item.timestamp}
                </time>
              </div>
              {item.operator ? (
                <div className="text-text-tertiary mt-0.5 flex items-center gap-1 text-[11px] leading-4">
                  <span className="bg-bg-tertiary border-border inline-flex max-w-full truncate rounded border px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap">
                    {item.operator}
                  </span>
                </div>
              ) : null}
              {item.detail ? (
                <p className="text-text-secondary m-0 mt-1 text-xs leading-relaxed break-words">{item.detail}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export { Timeline };
