'use client';
import { useEffect, useRef, useState } from 'react';

export function useClipboard(onCopy?: () => void) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const copy = async (text: string | Promise<string>) => {
    setCopied(false);
    let success = false;

    if (navigator.clipboard && window.isSecureContext) {
      try {
        if (typeof text === 'string') {
          await navigator.clipboard.writeText(text);
        } else if (typeof ClipboardItem === 'function' && typeof navigator.clipboard.write === 'function') {
          // 在点击的用户手势内发起写入，异步正文就绪后再生成剪贴板内容。
          await navigator.clipboard.write([
            new ClipboardItem({ 'text/plain': text.then((value) => new Blob([value], { type: 'text/plain' })) }),
          ]);
        } else {
          await navigator.clipboard.writeText(await text);
        }
        success = true;
      } catch (err) {
        console.error('Clipboard API failed, fallback to execCommand', err);
      }
    }

    if (!success) {
      const value = await text;
      const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const textarea = document.createElement('textarea');
      try {
        textarea.value = value;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        // 模态框的焦点锁会拒绝对话框外的选区；回退输入框必须留在当前对话框内。
        const container = previousFocus?.closest('[role="dialog"],dialog') ?? document.body;
        container.appendChild(textarea);
        textarea.focus();
        textarea.select();
        success = document.activeElement === textarea && document.execCommand('copy');
      } catch (err) {
        console.error('Fallback copy failed', err);
      } finally {
        textarea.remove();
        previousFocus?.focus({ preventScroll: true });
      }
    }

    if (success) {
      setCopied(true);
      onCopy?.();
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(false), 2000);
    }
    return success;
  };

  return { copied, copy };
}
