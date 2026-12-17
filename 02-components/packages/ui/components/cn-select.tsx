'use client';

import { cn } from '@tier0/utils';
import _ from 'lodash';
import { useTranslations } from 'next-intl';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from './ui/select';

/** disabled：选项列出来但不能选（原因写在 label 或 title 里） */
type CnSelectOption = { label: React.ReactNode; value: string; title?: string; disabled?: boolean };

export interface CnSelectProps extends Pick<
  React.ComponentProps<typeof SelectTrigger>,
  'id' | 'aria-label' | 'aria-labelledby' | 'aria-describedby' | 'aria-invalid' | 'aria-required'
> {
  options: CnSelectOption[];
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onValueChange?: (value: string) => void;
  className?: string;
  contentClassName?: string;
  /** 下拉浮层渲染容器：在 AntD Drawer 等需隔离 focus 的弹层内使用，避免 portal 到 body 引发误关。 */
  container?: HTMLElement | null;
  itemClassName?: string;
  size?: 'xs' | 'sm' | 'default';
  withBorder?: boolean;
  disabled?: boolean;
  /** 浮层展开方向；缺省由 Radix 按可用空间自动翻转 */
  side?: 'top' | 'right' | 'bottom' | 'left';
  /** 关闭自动翻转以固定 side；超长时须配 contentClassName 限高，否则会溢出视口 */
  avoidCollisions?: boolean;
}

function getOptionTitle(option?: CnSelectOption, fallback?: string) {
  if (option?.title) return option.title;
  if (_.isString(option?.label) || _.isNumber(option?.label)) return String(option.label);
  return fallback;
}

export default function CnSelect({
  options,
  placeholder,
  value,
  defaultValue,
  open,
  onOpenChange,
  onValueChange,
  className,
  contentClassName,
  container,
  itemClassName,
  size,
  withBorder,
  disabled,
  side,
  avoidCollisions,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
}: CnSelectProps) {
  const t = useTranslations();
  const selectedOption = _.find(options, { value: value ?? defaultValue });
  const triggerTitle = getOptionTitle(selectedOption, placeholder);

  return (
    <Select
      value={value}
      defaultValue={defaultValue}
      open={open}
      onOpenChange={onOpenChange}
      onValueChange={onValueChange}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-required={ariaRequired}
        withBorder={withBorder}
        className={cn('cursor-pointer', className)}
        size={size}
        title={triggerTitle}
        disabled={disabled}
      >
        <SelectValue placeholder={placeholder ?? t('ui.select.placeholder')} />
      </SelectTrigger>
      <SelectContent className={contentClassName} container={container} side={side} avoidCollisions={avoidCollisions}>
        <SelectGroup>
          {_.map(options, (option) => {
            const { value, label, disabled: optionDisabled } = option;
            const optionTitle = getOptionTitle(option);

            return (
              <SelectItem
                className={itemClassName}
                key={value}
                value={value}
                title={optionTitle}
                textValue={optionTitle}
                disabled={optionDisabled}
              >
                {label}
              </SelectItem>
            );
          })}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
