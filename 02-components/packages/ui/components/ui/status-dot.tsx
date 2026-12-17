import { cn } from '@tier0/utils';
import * as React from 'react';

export type StatusDotTone = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'accent' | 'unknown';

const DOT_TONE_CLASS: Record<StatusDotTone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-error',
  info: 'bg-blue-color',
  accent: 'bg-theme-highlight',
  neutral: 'bg-text-tertiary',
  unknown: 'border border-dashed border-text-tertiary bg-transparent',
};

const LABEL_TONE_CLASS: Record<StatusDotTone, string> = {
  success: 'text-success',
  warning: 'text-amber-color',
  error: 'text-error',
  info: 'text-blue-color',
  accent: 'text-highlight-text-deep',
  neutral: 'text-text-secondary',
  unknown: 'text-text-tertiary',
};

export interface StatusDotProps extends React.ComponentProps<'span'> {
  tone?: StatusDotTone;
  label?: React.ReactNode;
  pulse?: boolean;
  size?: 'sm' | 'md';
}

function StatusDot({ tone = 'neutral', label, pulse = false, size = 'sm', className, ...props }: StatusDotProps) {
  const dotSize = size === 'md' ? 'size-2.5' : 'size-2';
  const showPulse = pulse && tone !== 'unknown' && tone !== 'neutral';

  return (
    <span
      data-slot="status-dot"
      data-tone={tone}
      className={cn('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap', className)}
      {...props}
    >
      <span className={cn('relative inline-flex shrink-0 items-center justify-center', dotSize)}>
        {showPulse && (
          <span
            aria-hidden="true"
            className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-50', DOT_TONE_CLASS[tone])}
          />
        )}
        <span aria-hidden="true" className={cn('relative inline-flex rounded-full', dotSize, DOT_TONE_CLASS[tone])} />
      </span>
      {label !== undefined && label !== null && (
        <span className={cn('text-xs leading-none font-medium whitespace-nowrap', LABEL_TONE_CLASS[tone])}>
          {label}
        </span>
      )}
    </span>
  );
}

export { StatusDot };
