/**
 * 安全跳转（开放重定向防护）的共享校验：两个 app 的"跳到用户/外部给的地址"入口都走这里，
 * 通知链接校验（saas-dashboard `isSafeActionHref`）复用同一套主机白名单规则，不再各写一份。
 * 纯函数、无框架依赖：packages 内禁止 `@/` 别名与 `next/*`。
 */

/**
 * 平台可信根域名：主机名等于其一或是其**恰好一级**子域名（`dev.tier0.cn`、`test-admin.tier0.dev`）才算可信，
 * 二级及以上子域（`abc.apps.tier0.dev`）默认不可信——App 网关域只能经 extraHosts 精确放行（见 appGatewayHosts）。
 * 一律小写、不含端口与前导点。
 * 清单镜像后端 `service/syssvr/internal/domain/notification/constants.go`（LinkPlatformDomains）。
 * 前端放行范围是根域、一级子域，以及发送方 App 自己的网关主机（appGatewayHosts）；
 * 后端 NormalizeLink 于 2026-11-02 按同一规则收紧。后端改清单/规则这里必须手动同步。
 * tier0.app：文档站 clouddoc.tier0.app 所在域，2026-11-02 拍板。
 * studio.tier0.cn：阿里云测试环境站点 dev.studio.tier0.cn 相对 tier0.cn 是二级子域，单靠 tier0.cn 会判不可信（通知链接点了不跳），
 * 故把 studio.tier0.cn 单列为根域（生产 studio.tier0.cn 本身已是 tier0.cn 的一级子域）；判定是「任一根域命中即可信」，
 * 所以 x.dev.studio.tier0.cn 这类再深一级的仍不可信。
 */
export const TIER0_TRUSTED_DOMAINS = ['tier0.dev', 'tier0.cn', 'tier0.app', 'studio.tier0.cn'] as const;

/** 拒绝原因（只用于 warn 日志与内部分支，不含任何输入原文） */
type RejectReason =
  | 'not-a-string'
  | 'empty'
  | 'forbidden-chars'
  | 'not-relative-path'
  | 'cross-origin'
  | 'invalid-url'
  | 'encoded-escape'
  | 'not-https'
  | 'non-ascii-authority'
  | 'userinfo'
  | 'untrusted-host'
  | 'absolute-url-not-allowed';

/** 解析相对路径用的占位源；解析后 origin 仍是它 = 没有被浏览器改判成跨站地址 */
const RELATIVE_BASE = 'https://relative.invalid';

/** 空白、C0/C1 控制字符、不可见格式字符（Cf）、任意反斜杠：URL 解析器会剥离或规范化它们，一律拒 */
const FORBIDDEN_CHARS = /[\s\u0000-\u001f\u007f-\u009f\\\p{Cf}]/u;

/** URL 解析器会静默剥离的字符（WHATWG：tab / LF / CR）；解码出来后剥掉再判 `//` 才等价于浏览器看到的形态 */
const URL_STRIPPED_CHARS = /[\t\n\r]/g;

/**
 * 对 path 解码一次；解码失败不是拒绝理由（浏览器同样不会解码坏的百分号序列）。
 * 逐段解码连续的 `%XX`：整串 decodeURIComponent 一旦抛异常就会整串放弃解码，攻击者在 `/%5Cevil.com` 后补个坏 `%`
 * 就能让下面的开头检查失效。某一段 UTF-8 不完整时退化为只解 ASCII 字节（`/ \ tab` 都在其中），高位字节原样保留。
 */
function decodePathOnce(path: string): string {
  return path.replace(/(?:%[0-9a-f]{2})+/gi, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch {
      return seq.replace(/%([0-7][0-9a-f])/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
    }
  });
}

const HTTPS_PREFIX = /^https:\/\//i;
const HTTP_PREFIX = /^https?:\/\//i;

/**
 * 站内相对路径校验，返回拒绝原因；通过返回 null。
 * 不变量：返回 null 的串，浏览器与 `new URL(raw, 当前源)` 解析后都不会离开当前 origin，
 * 且原始串里没有任何裸反斜杠 / 空白 / 控制字符（与后端口径一致），
 * 对 path 部分解码一次后不会变成 `//host` 或 `/\host` 开头（防下游先解码再导航）。
 * path 中段解码出的反斜杠（`/ws/a%5Cb`）和解码失败（`/ws/1/f/50%`）都不构成跳转风险，不拒。
 */
function checkRelativePath(raw: unknown): RejectReason | null {
  if (typeof raw !== 'string') return 'not-a-string';
  if (!raw) return 'empty';
  if (FORBIDDEN_CHARS.test(raw)) return 'forbidden-chars';
  if (!raw.startsWith('/')) return 'not-relative-path';
  let normalizedPathname: string;
  try {
    const resolved = new URL(raw, RELATIVE_BASE);
    if (resolved.origin !== RELATIVE_BASE) return 'cross-origin';
    normalizedPathname = resolved.pathname;
  } catch {
    return 'invalid-url';
  }
  // `?` / `#` 之后不是 path，编码斜杠出现在 query / hash 里不构成跳转风险。
  // 原始 path 与「点段规范化后的 pathname」都要查：`/.//evil.com`、`/%2e%2e//evil.com` 规范化后以 `//` 开头，
  // `/./%2F/evil.com` 规范化后残留编码斜杠，下游若取 pathname 再导航就会跳出站外
  const path = raw.split(/[?#]/, 1)[0];
  for (const candidate of [path, normalizedPathname]) {
    // 先剥掉解码出的 tab/换行再判开头：URL 解析器会剥离它们，`/%09%5Cevil.com` 在浏览器眼里就是 `/\evil.com`
    const decoded = decodePathOnce(candidate).replace(URL_STRIPPED_CHARS, '');
    if (decoded.startsWith('//') || decoded.startsWith('/\\')) return 'encoded-escape';
  }
  return null;
}

/**
 * 主机名是否为平台可信域：根域本身，或根域下恰好一级的非空子域标签。
 * 入参必须是 URL 解析后的 hostname：解析器会把主机名里的 `%2e` 解码成点，按原始串数层级会被绕过。
 */
function isPlatformHost(host: string): boolean {
  return TIER0_TRUSTED_DOMAINS.some((domain) => {
    if (host === domain) return true;
    if (!host.endsWith(`.${domain}`)) return false;
    const label = host.slice(0, host.length - domain.length - 1);
    return label.length > 0 && !label.includes('.');
  });
}

/**
 * `https:` 绝对地址校验，返回拒绝原因；通过返回 null。
 * 主机名必须精确命中 hosts；allowPlatformDomains 为 true 时还接受平台可信域（isPlatformHost）。不带 userinfo。
 * 宁拒勿放：授权段含非 ASCII（IDN、全角句点会被解析器映射成 ASCII 点）与尾点 FQDN 按未命中处理。
 */
function checkHttpsUrl(raw: unknown, hosts: readonly string[], allowPlatformDomains: boolean): RejectReason | null {
  if (typeof raw !== 'string') return 'not-a-string';
  if (!raw) return 'empty';
  if (FORBIDDEN_CHARS.test(raw)) return 'forbidden-chars';
  // 必须是 `https://` 开头（大小写不敏感）：`https:tier0.dev/x` 这类缺 `//` 的写法 URL 解析器能接受，但后端会拒
  if (!HTTPS_PREFIX.test(raw)) return 'not-https';
  // 授权段（`://` 后到首个 / ? # 之前）必须是纯 ASCII，否则看起来不像 tier0.dev 的串可能被解析器映射成它
  const authority = /^[^:/?#]+:\/\/([^/?#]*)/.exec(raw)?.[1] ?? '';
  if (/[^\x00-\x7f]/.test(authority)) return 'non-ascii-authority';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'invalid-url';
  }
  if (url.protocol !== 'https:') return 'not-https';
  if (url.username || url.password) return 'userinfo';
  const host = url.hostname;
  if (!host) return 'untrusted-host';
  const trusted =
    (allowPlatformDomains && isPlatformHost(host)) || hosts.some((allowed) => host === allowed.toLowerCase());
  return trusted ? null : 'untrusted-host';
}

/**
 * 是否站内相对路径：`/` 开头，第二个字符不是 `/` 也不是 `\`，原始串任意位置不含反斜杠/空白/控制/不可见字符，
 * 且 path 部分（`?` `#` 之前）及其点段规范化后的 pathname 解码一次后仍不以 `//` 或 `/\` 开头（`/%5Cevil.com`、`/%2F/evil.com`
 * 会被下游解码后当成跨站地址）。解码失败（坏的百分号编码）不是拒绝理由，见 decodePathOnce。
 */
export function isSafeRelativePath(raw: string): boolean {
  return checkRelativePath(raw) === null;
}

/**
 * 是否可信的 `https:` 绝对地址：主机名是 TIER0_TRUSTED_DOMAINS 本身或其恰好一级子域，或精确命中 extraHosts
 * （一律小写、不含子域通配；多级子域如 App 网关域只能这样放行）；不带 userinfo，授权段纯 ASCII。不放行 `http:`。
 */
export function isTrustedHttpsUrl(raw: string, extraHosts: readonly string[] = []): boolean {
  return checkHttpsUrl(raw, extraHosts, true) === null;
}

/**
 * `https:` 绝对地址的主机名是否**精确**命中 hosts（大小写不敏感）：与 isTrustedHttpsUrl 同一套 URL 校验，
 * 但不接受平台根域与一级子域。用于只许落到某几台指定主机的场景（如 install 页只认该 App 自己的网关域）。
 * hosts 为空时一律拒绝。
 */
export function isHttpsUrlOnHosts(raw: string, hosts: readonly string[]): boolean {
  return checkHttpsUrl(raw, hosts, false) === null;
}

/** App ID 的 UUID 格式（不区分大小写，version 1-8、variant 89ab）；网关标签只认它，shortcut-icon 的 appId 校验也复用 */
export const APP_ID_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** 单个 DNS 标签（LDH，≤63，首尾非连字符）：不含点，拼进主机名不会改变层级 */
const GATEWAY_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** 网关域名后缀：点分隔的 LDH 标签序列，无前导/尾随点、无空标签 */
const GATEWAY_SUFFIX_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/;

/**
 * 某个 App 的全部合法网关主机：`{网关标签}.{后缀}`，后缀取自 APP_GATEWAY_DOMAIN_SUFFIXES（调用方拆成数组传入）。
 *
 * 网关标签 = appId 原样（UUID）转小写，不截断、不替换字符：App 部署地址由 build-deploy 以
 * `fmt.Sprintf("%s://%s.%s/", scheme, req.AppID, BaseDomain)` 生成（uns-swe/apps/build-deploy/internal/deploy/controller.go:266），
 * 网关按 Host 去掉 `.apps.<base>` 后剩下的**单级**子域查路由（gateway.go matchSubdomain）。
 * 转小写是因为 URL 主机名天然小写，比较前必须同口径。
 *
 * 兜底说明：后端目前允许非 App 绑定的 Key 自报 `sender{type:app, id:任意}`，前端无法根治，这里只能兜底——
 * appId 必须是 UUID 才产出主机，`api` / `www` / `admin` 之类标签拼不出网关主机。根治需要后端收紧发送方身份。
 *
 * 安全不变量：返回的每个主机相对其后缀恰好多一级。appId 不是合法单个 DNS 标签（空、含 `.` `/` `@` `:`、空白、非 ASCII、超长）
 * 时返回空数组——否则 `abc.def` 会拼出 `abc.def.apps.tier0.dev` 这种多级主机；后缀不合法（空、带前导/尾随点、含路径或空白）
 * 或只有单个 label（如 `dev`，会拼出 `evil.dev`）的项被跳过。
 * suffixes 为空 = 没有合法网关主机，调用方据此拒绝而不是放行。
 */
export function appGatewayHosts(appId: string, suffixes: readonly string[]): string[] {
  if (typeof appId !== 'string') return [];
  const label = appId.toLowerCase();
  if (!APP_ID_UUID_PATTERN.test(label) || !GATEWAY_LABEL_PATTERN.test(label)) return [];
  const hosts = new Set<string>();
  for (const raw of suffixes) {
    if (typeof raw !== 'string') continue;
    const suffix = raw.trim().toLowerCase();
    if (suffix.includes('.') && GATEWAY_SUFFIX_PATTERN.test(suffix)) hosts.add(`${label}.${suffix}`);
  }
  return [...hosts];
}

/**
 * 把外部给的跳转目标（`?redirect=`、`?next=`、回调参数等）收敛成可安全导航的地址。
 * 默认只收站内相对路径；跨子域场景（如 app.tier0.dev -> clouddoc.tier0.app）才开 allowTrustedAbsolute，
 * 此时额外放行平台域名（TIER0_TRUSTED_DOMAINS 根域或其恰好一级子域）及 extraHosts 精确命中的 `https:` 绝对地址。
 *
 * - raw 为空（null / undefined / 空串）：直接返回 fallback，不 warn——参数缺省不算攻击。
 * - 其余不通过校验：`console.warn` 后返回 fallback。warn 只给拒绝原因与长度，**禁止打印 raw**
 *   （可能带 OAuth code / token）。
 * - fallback 由调用方保证是安全的站内路径，这里不再校验。
 */
export function toSafeRedirect(
  raw: string | null | undefined,
  fallback: string,
  options: { allowTrustedAbsolute?: boolean; extraHosts?: readonly string[] } = {}
): string {
  if (raw == null || raw === '') return fallback;
  const relativeReason = checkRelativePath(raw);
  if (relativeReason === null) return raw;

  let reason: RejectReason = relativeReason;
  if (options.allowTrustedAbsolute) {
    const absoluteReason = checkHttpsUrl(raw, options.extraHosts ?? [], true);
    if (absoluteReason === null) return raw;
    // 以 `/` 开头的只可能是相对路径候选，保留相对路径的原因；否则按绝对地址的原因报
    if (relativeReason === 'not-relative-path') reason = absoluteReason;
  } else if (relativeReason === 'not-relative-path' && HTTP_PREFIX.test(raw)) {
    reason = 'absolute-url-not-allowed';
  }

  console.warn('[safe-redirect] rejected', { reason, length: typeof raw === 'string' ? raw.length : 0 });
  return fallback;
}
