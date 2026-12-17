import { cn } from '@tier0/utils';
import * as React from 'react';

export type KeyValueTone = 'default' | 'muted' | 'success' | 'warning' | 'error' | 'info' | 'accent';

const VALUE_TONE_CLASS: Record<KeyValueTone, string> = {
  default: 'text-text',
  muted: 'text-text-tertiary',
  success: 'text-success',
  warning: 'text-amber-color',
  error: 'text-error',
  info: 'text-blue-color',
  accent: 'text-highlight-text-deep',
};

export interface KeyValueProps extends React.ComponentProps<'div'> {
  label: React.ReactNode;
  value?: React.ReactNode;
  unit?: string;
  unknown?: boolean;
  unknownText?: React.ReactNode;
  layout?: 'row' | 'stacked';
  tone?: KeyValueTone;
  mono?: boolean;
}

function KeyValue({
  label,
  value,
  unit,
  unknown = false,
  unknownText = '—',
  layout = 'row',
  tone = 'default',
  mono = true,
  className,
  ...props
}: KeyValueProps) {
  const isEmpty = unknown || value === undefined || value === null || value === '';
  const displayValue = isEmpty ? unknownText : value;
  const resolvedTone = isEmpty ? 'muted' : tone;
  const isLongText = typeof displayValue === 'string' && displayValue.length > 20 && !unit;

  return (
    <div
      data-slot="key-value"
      data-unknown={isEmpty ? 'true' : undefined}
      className={cn(
        'min-w-0',
        layout === 'stacked'
          ? 'flex flex-col gap-0.5 py-1'
          : 'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1',
        className
      )}
      {...props}
    >
      <span
        className="text-text-tertiary shrink-0 text-xs leading-4 font-normal"
        title={typeof label === 'string' ? label : undefined}
      >
        {label}
      </span>
      <span
        className={cn(
          'inline-flex items-baseline gap-1 text-xs leading-4 font-semibold tabular-nums',
          isLongText ? 'min-w-0 justify-end text-right break-words' : 'shrink-0 whitespace-nowrap',
          mono && !isLongText && 'font-mono',
          VALUE_TONE_CLASS[resolvedTone]
        )}
      >
        <span>{displayValue}</span>
        {!isEmpty && unit ? (
          <span className="text-text-tertiary text-[11px] font-normal whitespace-nowrap">{unit}</span>
        ) : null}
      </span>
    </div>
  );
}

export interface KeyValueListItem {
  id?: string;
  label: React.ReactNode;
  value?: React.ReactNode;
  unit?: string;
  unknown?: boolean;
  tone?: KeyValueTone;
}

export interface KeyValueListProps extends React.ComponentProps<'div'> {
  items: readonly KeyValueListItem[];
  columns?: 1 | 2 | 3;
  layout?: 'row' | 'stacked';
  unknownText?: React.ReactNode;
  divided?: boolean;
}

function KeyValueList({
  items,
  columns = 1,
  layout = 'row',
  unknownText = '—',
  divided = true,
  className,
  style,
  ...props
}: KeyValueListProps) {
  const minCellPx = layout === 'stacked' ? (columns === 3 ? 140 : 160) : columns === 3 ? 220 : 210;
  const gridStyle =
    columns > 1 ? { gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minCellPx}px), 1fr))`, ...style } : style;

  return (
    <div
      data-slot="key-value-list"
      style={gridStyle}
      className={cn(
        'min-w-0',
        columns > 1 ? 'grid gap-x-6 gap-y-2' : 'flex flex-col',
        columns === 1 && divided && 'divide-y divide-[var(--uns-card-detail-rule,var(--tier0-border))]',
        columns > 1 &&
          divided &&
          '[&>[data-slot=key-value]]:border-b [&>[data-slot=key-value]]:border-[var(--uns-card-detail-rule,var(--tier0-border))] [&>[data-slot=key-value]]:pb-1.5',
        className
      )}
      {...props}
    >
      {items.map((item, index) => (
        <KeyValue
          key={item.id ?? String(index)}
          label={item.label}
          value={item.value}
          unit={item.unit}
          unknown={item.unknown}
          unknownText={unknownText}
          layout={layout}
          tone={item.tone}
        />
      ))}
    </div>
  );
}

export { KeyValue, KeyValueList };
