import { cn } from '@tier0/utils';
import { AlertCircle, Check, HelpCircle } from 'lucide-react';
import * as React from 'react';

export type StepStatus = 'done' | 'active' | 'error' | 'pending' | 'unknown';

export interface StepItem {
  id?: string;
  title: string;
  description?: string;
  status: StepStatus;
  meta?: string;
}

export interface StepsProps extends React.ComponentProps<'ol'> {
  items: readonly StepItem[];
  orientation?: 'horizontal' | 'vertical';
  compact?: boolean;
}

const INDICATOR_CLASS: Record<StepStatus, string> = {
  done: 'border-success-secondary bg-success-tertiary text-success dark:border-success/40 dark:bg-success/20',
  active: 'border-highlight-border bg-highlight-bg-primary text-highlight-foreground font-semibold',
  error: 'border-error-secondary bg-error-tertiary text-error dark:border-error/40 dark:bg-error/20',
  pending: 'border-border bg-bg-tertiary text-text-tertiary',
  unknown: 'border-dashed border-border bg-bg-secondary text-text-tertiary',
};

const CONNECTOR_CLASS: Record<StepStatus, string> = {
  done: 'bg-success/45',
  active: 'bg-theme-highlight/50',
  error: 'bg-error/45',
  pending: 'bg-border-strong',
  unknown: 'bg-border',
};

function renderStepMarker(status: StepStatus, index: number) {
  if (status === 'done') return <Check aria-hidden="true" className="size-3.5" />;
  if (status === 'error') return <AlertCircle aria-hidden="true" className="size-3.5" />;
  if (status === 'unknown') return <HelpCircle aria-hidden="true" className="size-3.5" />;
  return <span className="font-mono text-[11px] leading-none tabular-nums">{index + 1}</span>;
}

function Steps({ items, orientation = 'horizontal', compact = false, className, ...props }: StepsProps) {
  if (orientation === 'vertical') {
    return (
      <ol
        data-slot="steps"
        data-orientation="vertical"
        className={cn('m-0 flex list-none flex-col p-0', className)}
        {...props}
      >
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li
              key={item.id ?? String(index)}
              data-step-status={item.status}
              className="relative flex min-h-10 min-w-0 gap-3 pb-0 last:min-h-6"
            >
              <div className="flex shrink-0 flex-col items-center">
                <span
                  className={cn(
                    'inline-flex size-6 shrink-0 items-center justify-center rounded-full border',
                    INDICATOR_CLASS[item.status]
                  )}
                >
                  {renderStepMarker(item.status, index)}
                </span>
                {!isLast && <span aria-hidden="true" className={cn('m-0 w-px flex-1', CONNECTOR_CLASS[item.status])} />}
              </div>
              <div className={cn('min-w-0 flex-1 pt-0.5', !isLast && item.description && 'pb-3')}>
                <div className="flex min-w-0 items-baseline justify-between gap-2">
                  <span
                    className={cn(
                      'min-w-0 truncate text-xs leading-5 font-medium',
                      item.status === 'pending' || item.status === 'unknown' ? 'text-text-tertiary' : 'text-text'
                    )}
                    title={item.title}
                  >
                    {item.title}
                  </span>
                  {item.meta ? (
                    <span className="text-text-tertiary shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums">
                      {item.meta}
                    </span>
                  ) : null}
                </div>
                {item.description ? (
                  <p className="text-text-tertiary m-0 mt-0.5 text-xs leading-4">{item.description}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div className="@container min-w-0">
      <ol
        data-slot="steps"
        data-orientation="horizontal"
        className={cn(
          'm-0 flex min-w-0 list-none flex-col p-0 @[340px]:flex-row @[340px]:items-start @[340px]:gap-2 @[340px]:overflow-x-auto',
          className
        )}
        {...props}
      >
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li
              key={item.id ?? String(index)}
              data-step-status={item.status}
              className={cn(
                'flex min-w-0 flex-row gap-2.5 pb-2.5 last:pb-0 @[340px]:flex-1 @[340px]:flex-col @[340px]:gap-1.5 @[340px]:pb-0',
                items.length <= 4 ? '@[340px]:min-w-[72px]' : '@[340px]:min-w-[92px]',
                compact && '@[340px]:min-w-[68px]'
              )}
            >
              <div className="flex shrink-0 flex-col items-center @[340px]:w-full @[340px]:flex-row @[340px]:gap-2">
                <span
                  className={cn(
                    'inline-flex size-6 shrink-0 items-center justify-center rounded-full border',
                    INDICATOR_CLASS[item.status]
                  )}
                >
                  {renderStepMarker(item.status, index)}
                </span>
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mt-1 min-h-3 w-px flex-1 @[340px]:mt-0 @[340px]:h-px @[340px]:min-h-0 @[340px]:w-auto @[340px]:min-w-4',
                      CONNECTOR_CLASS[item.status]
                    )}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 pt-0.5 @[340px]:pt-0 @[340px]:pr-2">
                <div className="flex min-w-0 items-baseline justify-between gap-2 @[340px]:block">
                  <div
                    className={cn(
                      'min-w-0 truncate text-xs leading-5 font-medium @[340px]:leading-4',
                      item.status === 'pending' || item.status === 'unknown' ? 'text-text-tertiary' : 'text-text'
                    )}
                    title={item.title}
                  >
                    {item.title}
                  </div>
                  {item.meta ? (
                    <div className="text-text-tertiary shrink-0 truncate font-mono text-[11px] leading-4 whitespace-nowrap tabular-nums @[340px]:mt-0.5">
                      {item.meta}
                    </div>
                  ) : null}
                </div>
                {!compact && item.description ? (
                  <div className="text-text-tertiary mt-0.5 text-[11px] leading-4 @[340px]:line-clamp-2">
                    {item.description}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export { Steps };
