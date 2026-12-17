'use client';

import { cn } from '@tier0/utils';
import DOMPurify, { type Config } from 'dompurify';
import { useMemo, useSyncExternalStore } from 'react';

export type ComRichContentDensity = 'compact' | 'default';

export interface ComRichContentProps {
  html?: string;
  className?: string;
  density?: ComRichContentDensity;
}

const richContentClassName = [
  'max-w-full break-words text-text',
  // 内联 style 写的 position:fixed 全屏遮罩会被裁剪在正文框内
  '[contain:paint]',
  // ponytail: ! 压过 @tier0/theme 未分层的全局 a{color}，改成 @layer base 影响面太大；链接色对齐邮件模板 #7ea815（highlight-text-accent，主人 2026-09-08 拍板）
  '[&_a]:text-highlight-text-accent! [&_a]:underline! [&_a]:underline-offset-2',
  '[&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-text-secondary',
  '[&_code]:rounded [&_code]:bg-bg-tertiary [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono',
  '[&_h1]:mb-2 [&_h1]:font-semibold [&_h1]:text-text',
  '[&_h2]:mb-2 [&_h2]:mt-3 [&_h2]:font-semibold [&_h2]:text-text',
  '[&_h3]:mb-1.5 [&_h3]:mt-2.5 [&_h3]:font-semibold [&_h3]:text-text',
  '[&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-md',
  '[&_li]:my-0.5',
  '[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5',
  '[&_p]:mb-2 [&_p:last-child]:mb-0',
  '[&_pre]:my-2 [&_pre]:max-w-full [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-bg-tertiary [&_pre]:p-2',
  '[&_pre_code]:bg-transparent [&_pre_code]:p-0',
  '[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5',
].join(' ');

const densityClassName: Record<ComRichContentDensity, string> = {
  compact:
    'text-xs leading-5 [&_h1]:text-base [&_h1]:leading-6 [&_h2]:text-sm [&_h2]:leading-5 [&_h3]:text-xs [&_h3]:leading-5',
  default:
    'text-sm leading-5 [&_h1]:text-xl [&_h1]:leading-5 [&_h2]:text-lg [&_h2]:leading-5 [&_h3]:text-base [&_h3]:leading-5',
};

// 通知正文来自平台后台，存量 sys_message_info 里还有未转义的历史数据，渲染前必须净化（承诺：通知内容不在 Tier0 域名下执行脚本）。
// 主人 2026-11-03 拍板：人写的平台公告支持 html，规则只拦能执行或嵌入的东西，所以由第三批的白名单改回「DOMPurify 默认净化 + 禁用清单」：
// 默认配置本身就会去掉 script、on* 属性、javascript: 链接，并保留 div / table（bgcolor / width / cellpadding）/ 内联 style，整页邮件 HTML 在站内信里不会被剥坏。
// - FORBID_TAGS：style 会改整个页面的样式（内联 style 属性放行）；form / 表单控件可做钓鱼；iframe / frame / object / embed 是嵌入；
//   base / link / meta 改文档级行为；svg / math 是 mXSS 的常见载体。
// - FORBID_ATTR：popover 系列 / commandfor / command（Popover / Invoker Commands API 可让正文无脚本地驱动页面上别的元素，含 Tier0 自己的 id）；
//   srcdoc / formaction 是嵌入文档与表单改写入口。
// - ADD_ATTR target：默认配置不放行 target，链接需要它新开窗口；rel 在下面的 hook 里统一改写。
const SANITIZE_CONFIG: Config = {
  ADD_ATTR: ['target'],
  FORBID_TAGS: [
    'style',
    'form',
    'input',
    'button',
    'textarea',
    'select',
    'iframe',
    'frame',
    'frameset',
    'object',
    'embed',
    'base',
    'link',
    'meta',
    'svg',
    'math',
  ],
  FORBID_ATTR: ['popover', 'popovertarget', 'popovertargetaction', 'commandfor', 'command', 'srcdoc', 'formaction'],
};

// 独立实例：hook 只挂在这一个实例上，不碰全局默认的 DOMPurify，避免影响 bundle 里其他使用 dompurify 的库。
// 只在客户端（有 window）惰性创建并缓存；服务端永远是 undefined（fail closed）。
let purifyInstance: ReturnType<typeof DOMPurify> | undefined;

function getPurify(): ReturnType<typeof DOMPurify> | undefined {
  if (typeof window === 'undefined') return undefined;
  if (!purifyInstance) {
    const instance = DOMPurify(window);
    // 带 target 的链接 rel 一律改写成 noopener noreferrer：正文自带的 rel 可能是 opener（反向 tabnabbing）
    instance.addHook('afterSanitizeAttributes', (node) => {
      if (node.nodeName.toLowerCase() === 'a' && node.hasAttribute('target')) {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    });
    purifyInstance = instance;
  }
  return purifyInstance;
}

/**
 * fail closed：没有 DOM 的环境（SSR / 非浏览器）里拿不到实例或 isSupported 为 false，
 * 此时返回空串，绝不回落到原始 html。
 */
export function sanitizeRichHtml(html: string): string {
  if (!html) return '';
  const purify = getPurify();
  if (!purify || !purify.isSupported || typeof purify.sanitize !== 'function') return '';
  return purify.sanitize(html, SANITIZE_CONFIG);
}

const subscribeNoop = () => () => undefined;

export default function ComRichContent({ html = '', className, density = 'default' }: ComRichContentProps) {
  // 服务端渲染与 hydration 首帧恒为 false → 输出空内容（与服务端 HTML 一致，不产生 hydration 差异）；
  // 纯客户端挂载（弹窗/预览打开后才渲染）直接取 true，首帧即有内容。
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
  const safeHtml = useMemo(() => (isClient ? sanitizeRichHtml(html) : ''), [isClient, html]);

  return (
    <div
      className={cn(richContentClassName, densityClassName[density], className)}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}
