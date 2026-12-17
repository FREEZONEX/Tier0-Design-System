import { cn } from '@tier0/utils';
import { useTranslations } from 'next-intl';
import type { ComponentPropsWithoutRef } from 'react';

type ComGlobalSpinnerSize = 'page' | 'section' | 'inline';

interface ComGlobalSpinnerProps extends ComponentPropsWithoutRef<'span'> {
  size?: ComGlobalSpinnerSize;
}

const spinnerSizeClassNames: Record<ComGlobalSpinnerSize, string> = {
  page: 'global-spinner--page',
  section: 'global-spinner--section',
  inline: 'global-spinner--inline',
};

function GlobalSpinner({ className, size = 'page', ...props }: ComGlobalSpinnerProps) {
  return (
    <span
      role="status"
      className={cn('global-spinner block', spinnerSizeClassNames[size], className)}
      data-size={size}
      {...props}
    />
  );
}

function LocalizedGlobalSpinner(props: ComGlobalSpinnerProps) {
  const t = useTranslations();
  return <GlobalSpinner {...props} aria-label={t('ui.common.loading')} />;
}

function ComGlobalSpinner(props: ComGlobalSpinnerProps) {
  // The first-page fallback supplies its own label before the locale provider is available.
  return props['aria-label'] === undefined ? <LocalizedGlobalSpinner {...props} /> : <GlobalSpinner {...props} />;
}

export { ComGlobalSpinner, type ComGlobalSpinnerSize };
