'use client';

import { useClipboard } from '@tier0/hooks';
import { cn } from '@tier0/utils';
import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import React from 'react';

interface ComClipboardProps {
  text: string; // 要复制的文本
  className?: string; // 按钮的额外样式
  size?: number; // 图标大小
  onCopy?: () => void; // 复制成功回调
  /** 可访问名称：列表里有多个复制按钮时写明复制的是什么（如变量名）；不传时只有 title */
  'aria-label'?: string;
}

/**
 * ComClipboard 组件
 * 使用 useClipboard 管理复制逻辑
 */
const ComClipboard: React.FC<ComClipboardProps> = ({ text, className, size = 14, onCopy, 'aria-label': ariaLabel }) => {
  const { copied, copy } = useClipboard(onCopy);
  const t = useTranslations();

  return (
    <button
      aria-label={ariaLabel}
      onClick={() => copy(text)}
      className={cn(
        'inline-flex items-center justify-center transition-colors',
        'text-text-tertiary hover:text-text-secondary cursor-pointer',
        className
      )}
      title={copied ? t('ui.clipboard.copied') : t('ui.clipboard.copy')}
    >
      {copied ? <Check size={size} className="text-success" /> : <Copy size={size} />}
    </button>
  );
};

export default ComClipboard;
