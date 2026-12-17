import { isIP } from 'node:net';

export const UNTRUSTED_CLIENT_IP = 'shared-untrusted';
type IpFallbackReason = 'not_configured' | 'header_missing' | 'invalid_ip';
const WARNING_INTERVAL_MS = 5 * 60 * 1000;
const processState = globalThis as typeof globalThis & {
  __tier0SmsIpWarnings?: Partial<Record<IpFallbackReason, number>>;
};

export function warnClientIpFallback(reason: IpFallbackReason): void {
  const warnings = (processState.__tier0SmsIpWarnings ??= {});
  const now = Date.now();
  const previous = warnings[reason];
  if (previous !== undefined && now >= previous && now - previous < WARNING_INTERVAL_MS) return;
  warnings[reason] = now;
  // 保留已有日志事件名；只输出固定原因，不记录任何请求数据。
  console.warn(
    '[sms-client-ip] 可信 IP 不可用，将使用 shared-untrusted 公共限流桶，请检查 SMS_TRUSTED_IP_HEADER 及入口转发',
    { reason }
  );
}

/** 仅供 Node BFF 使用；部署入口必须覆盖指定头，并阻止绕过入口直连 BFF。 */
export function trustedClientIp(headers: Pick<Headers, 'get'>, configuredHeader: string): string {
  const header = configuredHeader.trim().toLowerCase();
  const value = header ? headers.get(header)?.trim() : '';
  if (value && isIP(value)) return value;
  warnClientIpFallback(!header ? 'not_configured' : !value ? 'header_missing' : 'invalid_ip');
  return UNTRUSTED_CLIENT_IP;
}
