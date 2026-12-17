'use client';

import {
  cn,
  formatPhoneForDisplay,
  getInvitationPhoneCandidates,
  parseInvitationPhoneNumber,
  type InvitationPhoneConfig,
} from '@tier0/utils';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

export type InvitationContactsProps = {
  targets: string[];
  draft: string;
  onTargetsChange: Dispatch<SetStateAction<string[]>>;
  onDraftChange: (value: string) => void;
  members: string[];
  pending?: string[];
  cooling?: ReadonlyMap<string, number>;
  disabled: boolean;
  phoneConfig: InvitationPhoneConfig;
  separator: RegExp;
  parseTargets: (
    input: string,
    config: InvitationPhoneConfig
  ) => { targets: string[]; invalid: string[]; invalidCountryCodes: string[]; unsupportedCountryTargets: string[] };
  locale: string;
  labels: {
    input: string;
    inputHint: string;
    editContact: string;
    removeTarget: string;
    invalidCountryCode: string;
    unsupportedPhoneCountry: string;
    invalidReason: string;
    duplicateReason: string;
    memberReason: string;
    pendingReason: string;
    smsCooldownReason: string;
    smsCooldownTime: (seconds: number) => string;
    selectCountryCode: string;
    countryCodeFor: (target: string) => string;
  };
};

type SuggestionTarget = 'draft' | 'last' | 'edit' | null;
const DRAFT_SUGGESTION_DELAY_MS = 400;

export function InvitationContacts({
  targets,
  draft,
  onTargetsChange,
  onDraftChange,
  members,
  pending = [],
  cooling,
  disabled,
  phoneConfig,
  separator,
  parseTargets,
  locale,
  labels,
}: InvitationContactsProps) {
  const input = useRef<HTMLInputElement>(null);
  const returningToDraft = useRef(false);
  const menuId = useId();
  const [popup, setPopup] = useState<SuggestionTarget>(null);
  const [selected, setSelected] = useState(-1);
  const [draftSettled, setDraftSettled] = useState(false);
  const [composing, setComposing] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');

  useEffect(() => {
    if (popup !== 'draft' || !draft || disabled || composing) return;
    const timer = setTimeout(() => setDraftSettled(true), DRAFT_SUGGESTION_DELAY_MS);
    return () => clearTimeout(timer);
  }, [popup, draft, disabled, composing]);

  useEffect(() => {
    if (!cooling?.size || !draft || composing || disabled) return;
    const blocked: string[] = [];
    const remaining: string[] = [];
    for (const entry of draft.split(separator)) {
      const normalized = parseTargets(entry, phoneConfig).targets[0];
      if (normalized && cooling.has(normalized)) blocked.push(formatPhoneForDisplay(normalized));
      else remaining.push(entry);
    }
    if (!blocked.length) return;
    // Precheck can block a number while it is still in the input. Give it a tag with a visible countdown.
    onTargetsChange((current) => [...current, ...blocked]);
    onDraftChange(
      remaining
        .map((entry) => entry.trim())
        .filter(Boolean)
        .join(', ')
    );
  }, [cooling, draft, composing, disabled, separator, parseTargets, phoneConfig, onTargetsChange, onDraftChange]);

  const lastIndex = targets.length - 1;
  const suggestionValue =
    popup === 'edit' ? editValue : popup === 'last' ? targets[lastIndex] : draftSettled ? draft : '';
  const candidates =
    popup && !disabled && !composing && suggestionValue
      ? getInvitationPhoneCandidates(suggestionValue.trim(), phoneConfig)
      : [];
  const activeRecipient = candidates.length ? (popup === 'last' ? lastIndex : popup === 'edit' ? editing : null) : null;
  const names = candidates.length ? new Intl.DisplayNames([locale], { type: 'region' }) : undefined;
  const optionId = (index: number) => menuId + '-' + index;
  const seen = new Set<string>();
  let showCountryError = false;
  let showUnsupportedCountryError = false;

  const entries = (text: string) =>
    text
      .split(separator)
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => {
        const phone = parseInvitationPhoneNumber(value, phoneConfig);
        return 'number' in phone ? formatPhoneForDisplay(phone.number) : value;
      });

  const show = (target: SuggestionTarget) => {
    setPopup(target);
    setSelected(-1);
    setDraftSettled(false);
  };

  const commit = (value: string, suggest: boolean) => {
    const newEntries = entries(value);
    if (newEntries.length) onTargetsChange((current) => [...current, ...newEntries]);
    if (value) onDraftChange('');
    if (suggest && newEntries.length > 0) show('last');
  };

  const dismissFromInput = () => {
    if (popup === 'draft' && candidates.length) commit(draft, false);
    show(null);
  };

  const focusDraft = () => {
    returningToDraft.current = true;
    input.current?.focus();
    returningToDraft.current = false;
  };

  const finishEdit = (suggest: boolean) => {
    if (editing === null) return;
    onTargetsChange((current) => current.flatMap((value, index) => (index === editing ? entries(editValue) : [value])));
    setEditing(null);
    if (suggest) focusDraft();
    show(suggest && editing === lastIndex ? 'last' : null);
  };

  const choose = (index: number) => {
    const candidate = candidates[index];
    if (!candidate) return;
    const number = formatPhoneForDisplay(candidate.number);
    if (popup === 'draft') {
      onTargetsChange((current) => [...current, number]);
      onDraftChange('');
    } else if (activeRecipient !== null) {
      onTargetsChange((current) => current.map((value, i) => (i === activeRecipient ? number : value)));
    }
    setEditing(null);
    if (popup === 'edit') focusDraft();
    show(null);
  };

  const handleMenuKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || !candidates.length) return false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const next =
        event.key === 'ArrowDown'
          ? (selected + 1) % candidates.length
          : selected <= 0
            ? candidates.length - 1
            : selected - 1;
      setSelected(next);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      show(null);
    } else if (event.key === 'Enter' && selected >= 0) {
      choose(selected);
    } else {
      return false;
    }
    event.preventDefault();
    return true;
  };

  const comboProps = (active: boolean) => ({
    role: 'combobox',
    'aria-autocomplete': 'list' as const,
    'aria-expanded': active,
    'aria-controls': active ? menuId : undefined,
    'aria-activedescendant': active && selected >= 0 ? optionId(selected) : undefined,
  });

  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <label htmlFor="invitation-targets" className="leading-5 font-medium">
        {labels.input}
        <span className="text-error">*</span>
      </label>
      <div
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) show(null);
        }}
      >
        <div
          className="border-border bg-bg focus-within:border-theme-plan-highlight flex max-h-[120px] min-h-10 flex-wrap items-center gap-1.5 overflow-y-auto rounded border px-2.5 py-2"
          onClick={(event) => {
            if (event.target === event.currentTarget && !disabled) {
              input.current?.focus();
              dismissFromInput();
            }
          }}
        >
          {targets.map((value, index) => {
            const parsed = parseTargets(value, phoneConfig);
            const normalized = parsed.targets[0];
            const cooldownSeconds = normalized ? cooling?.get(normalized) : undefined;
            const displayValue = normalized?.startsWith('+') ? formatPhoneForDisplay(normalized) : value;
            const missingCode = parsed.invalidCountryCodes.length > 0 && index !== activeRecipient;
            const unsupportedCountry = parsed.unsupportedCountryTargets.length > 0;
            showCountryError ||= missingCode;
            showUnsupportedCountryError ||= unsupportedCountry;
            const reasons = [
              ...(missingCode ? [labels.invalidCountryCode] : []),
              ...(unsupportedCountry ? [labels.unsupportedPhoneCountry] : []),
              ...(parsed.invalid.length > parsed.invalidCountryCodes.length + parsed.unsupportedCountryTargets.length
                ? [labels.invalidReason]
                : []),
              ...(normalized && seen.has(normalized) ? [labels.duplicateReason] : []),
              ...(normalized && members.includes(normalized) ? [labels.memberReason] : []),
              ...(normalized && pending.includes(normalized) ? [labels.pendingReason] : []),
            ];
            const invalid = reasons.length > 0;
            const description = [...reasons, ...(cooldownSeconds ? [labels.smsCooldownReason] : [])].join(' · ');
            if (normalized) seen.add(normalized);
            if (editing === index) {
              return (
                <Input
                  key={index}
                  autoFocus
                  {...comboProps(popup === 'edit' && candidates.length > 0)}
                  aria-label={labels.editContact}
                  value={editValue}
                  disabled={disabled}
                  highlightOnFocus={false}
                  className="border-theme-plan-highlight h-6 rounded px-2 py-0 text-xs shadow-none md:text-xs"
                  onFocus={(event) => event.target.select()}
                  onChange={(event) => {
                    setEditValue(event.target.value);
                    show('edit');
                  }}
                  onCompositionStart={() => setComposing(true)}
                  onCompositionEnd={() => setComposing(false)}
                  onBlur={() => {
                    if (!returningToDraft.current) finishEdit(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || handleMenuKey(event)) return;
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      finishEdit(true);
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      event.stopPropagation();
                      setEditing(null);
                      focusDraft();
                      show(null);
                    }
                  }}
                />
              );
            }

            const chip = (
              <span
                key={index}
                className={cn(
                  'inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-xs',
                  invalid
                    ? 'border-error text-error bg-error/5'
                    : cooldownSeconds
                      ? 'dark:border-border dark:bg-bg-secondary dark:text-text-secondary border-neutral-300 bg-neutral-100 text-neutral-600'
                      : 'dark:border-border dark:bg-bg-secondary border-neutral-300 bg-neutral-50',
                  cooldownSeconds && 'gap-1.5 py-[3px] pr-1.5 leading-3.5'
                )}
              >
                <Button
                  type="button"
                  variant="ghost"
                  className={cn(
                    'h-auto min-w-0 truncate rounded-none px-0 text-xs font-normal hover:bg-transparent',
                    invalid ? 'hover:text-error' : cooldownSeconds && 'hover:text-inherit',
                    cooldownSeconds && 'leading-3.5'
                  )}
                  aria-label={description ? displayValue + ': ' + description : undefined}
                  disabled={disabled}
                  onClick={() => {
                    setEditValue(displayValue);
                    setEditing(index);
                    show('edit');
                  }}
                >
                  {displayValue}
                </Button>
                {cooldownSeconds && (
                  <time
                    dateTime={`PT${cooldownSeconds}S`}
                    className="dark:text-text-secondary shrink-0 font-medium text-neutral-700 tabular-nums"
                  >
                    {labels.smsCooldownTime(cooldownSeconds)}
                  </time>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto rounded-none px-0 hover:bg-transparent hover:text-inherit"
                  disabled={disabled}
                  aria-label={labels.removeTarget}
                  onClick={() => {
                    onTargetsChange((current) => current.filter((_, i) => i !== index));
                    show(null);
                  }}
                >
                  <X className={cooldownSeconds ? 'size-2.5' : 'size-3'} />
                </Button>
              </span>
            );
            return description ? (
              <Tooltip key={index}>
                <TooltipTrigger asChild>{chip}</TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs break-words">{description}</TooltipContent>
              </Tooltip>
            ) : (
              chip
            );
          })}
          <Input
            ref={input}
            id="invitation-targets"
            {...comboProps(popup !== 'edit' && candidates.length > 0)}
            aria-label={labels.input}
            value={draft}
            disabled={disabled}
            highlightOnFocus={false}
            className="h-[22px] min-w-32 flex-1 rounded-none border-0 px-0 py-0 text-sm leading-5 shadow-none"
            placeholder={labels.inputHint}
            onFocus={() => show(null)}
            onClick={dismissFromInput}
            onChange={(event) => {
              onDraftChange(event.target.value);
              show('draft');
            }}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onBlur={() => {
              if (draft) {
                commit(draft, false);
                show(null);
              }
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || handleMenuKey(event)) return;
              if (event.key === 'Enter' || separator.test(event.key)) {
                event.preventDefault();
                commit(draft, true);
              }
            }}
            onPaste={(event) => {
              const text = event.clipboardData.getData('text/plain');
              if (!separator.test(text)) return;
              event.preventDefault();
              const field = event.currentTarget;
              const value =
                draft.slice(0, field.selectionStart ?? draft.length) +
                text +
                draft.slice(field.selectionEnd ?? draft.length);
              commit(value, true);
            }}
          />
        </div>
        {candidates.length > 0 && (
          <div className="bg-bg dark:border-border absolute inset-x-0 top-full z-20 mt-1 flex flex-col gap-2 rounded border border-neutral-200 px-3 pt-3 pb-2.5 shadow-[0_4px_6px_rgb(0_0_0/0.09)]">
            <div id={menuId + '-title'} className="flex flex-wrap items-center gap-x-1 text-xs leading-[normal]">
              <span className="dark:text-text font-medium text-neutral-900">{labels.selectCountryCode}</span>
              <span className="dark:text-text-secondary break-all text-neutral-500">
                {labels.countryCodeFor(suggestionValue)}
              </span>
            </div>
            <div id={menuId} role="listbox" aria-labelledby={menuId + '-title'} className="flex flex-col">
              {candidates.map(({ country, callingCode }, index) => (
                <Button
                  key={country}
                  id={optionId(index)}
                  type="button"
                  variant="ghost"
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === selected}
                  className={cn(
                    'dark:text-text dark:hover:text-text h-8 w-full justify-between gap-2 rounded px-2 text-xs leading-[normal] font-normal text-neutral-900 hover:text-neutral-900',
                    index === selected && 'bg-bg-tertiary'
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(index)}
                >
                  <span className="truncate">{names?.of(country) ?? country}</span>
                  <span className="dark:text-text-secondary shrink-0 text-neutral-600">{callingCode}</span>
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
      {showCountryError && (
        <p role="alert" className="text-error text-xs leading-4 break-words">
          {labels.invalidCountryCode}
        </p>
      )}
      {showUnsupportedCountryError && (
        <p role="alert" className="text-error text-xs leading-4 break-words">
          {labels.unsupportedPhoneCountry}
        </p>
      )}
    </div>
  );
}
