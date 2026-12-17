'use client';

import { cn } from '@tier0/utils';
import * as React from 'react';

export interface SegmentedOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedProps extends Omit<React.ComponentProps<'div'>, 'onChange'> {
  options: readonly SegmentedOption[];
  value: string;
  onValueChange?: (value: string) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  fullWidth?: boolean;
}

function Segmented({
  options,
  value,
  onValueChange,
  size = 'sm',
  disabled = false,
  fullWidth = false,
  className,
  ...props
}: SegmentedProps) {
  return (
    <div
      role="radiogroup"
      data-slot="segmented"
      className={cn(
        'border-border bg-bg-accent inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md border p-0.5',
        fullWidth && 'flex w-full',
        className
      )}
      {...props}
    >
      {options.map((option) => {
        const active = option.value === value;
        const itemDisabled = disabled || option.disabled;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={itemDisabled}
            data-state={active ? 'active' : 'inactive'}
            onClick={() => {
              if (!itemDisabled && option.value !== value) onValueChange?.(option.value);
            }}
            className={cn(
              'focus-visible:ring-ring/50 inline-flex shrink-0 cursor-pointer items-center justify-center rounded-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
              size === 'md' ? 'h-7 px-3 text-xs' : 'h-6 px-2.5 text-xs',
              fullWidth && 'flex-1',
              active ? 'bg-bg text-text shadow-xs' : 'text-text-tertiary hover:text-text bg-transparent'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export { Segmented };
