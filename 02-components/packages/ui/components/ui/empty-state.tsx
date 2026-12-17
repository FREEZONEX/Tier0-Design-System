import { cn } from '@tier0/utils';
import * as React from 'react';

export type EmptyStateTone = 'neutral' | 'warning' | 'error' | 'info';

const TONE_TITLE_CLASS: Record<EmptyStateTone, string> = {
  neutral: 'text-text',
  warning: 'text-amber-color',
  error: 'text-error',
  info: 'text-blue-color',
};

export interface EmptyStateProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  tone?: EmptyStateTone;
  compact?: boolean;
}

function EmptyState({
  title,
  description,
  icon,
  action,
  tone = 'neutral',
  compact = false,
  className,
  ...props
}: EmptyStateProps) {
  const inlineError = tone === 'error';
  return (
    <div
      data-slot="empty-state"
      data-tone={tone}
      className={cn(
        'bg-bg flex min-w-0 flex-col items-start text-left',
        compact ? 'gap-[3px] py-2' : 'gap-[3px] py-4',
        className
      )}
      {...props}
    >
      {inlineError ? (
        <div className="text-error flex items-center gap-1.5">
          {icon ? <div className="shrink-0">{icon}</div> : null}
          <div className="text-sm leading-5 font-semibold">{title}</div>
        </div>
      ) : (
        <>
          {icon ? <div className="text-text-tertiary mb-1 shrink-0">{icon}</div> : null}
          <div className={cn('text-sm leading-5 font-semibold', TONE_TITLE_CLASS[tone])}>{title}</div>
        </>
      )}
      {description ? <p className="text-text-secondary m-0 max-w-prose text-[13px] leading-5">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export { EmptyState };
