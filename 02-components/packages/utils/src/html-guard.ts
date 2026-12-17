import { asciiLower, findInHtmlTags, isTagSpace } from './html-tokenizer';
import { isSafeRelativePath } from './safe-redirect';

/**
 * 通知内容 HTML 预检（体验层）。
 *
 * 镜像后端 Tier0-Backend `service/syssvr/internal/domain/htmlguard/`（fix/notify-html-reject，2026-11-03 起富文本只拦可执行内容）：
 * - constants.go：已知元素表（纯文本口径）、富文本拒绝的标签 / URL 属性 / 危险协议
 * - htmlguard.go：纯文本口径（CheckPlainText）与 Tokenizer 遍历（walk）
 * - attrscan.go：按标签原文扫属性名（重复属性、未闭合残片里的 on* 属性）
 * - rich.go：富文本口径（CheckRichHTML）：脚本类标签、on* / srcdoc / formaction / meta refresh、URL 属性里的危险协议、重复的敏感属性、结尾残片
 * 改任何一边都要同步另一边；真正的拦截在后端，这里只是让用户保存前就看到问题。
 *
 * 后端用 golang.org/x/net/html 的 Tokenizer 按 token 判定，不建 DOM 树，所以这里同样按 token 扫描，而不是 DOMParser：
 * DOMParser 会丢掉未闭合的 `<img src=x`、吞掉游离的 `<td>` / `<body onload>` 的属性，口径对不齐。
 * 富文本口径用 html-tokenizer.ts（Tokenizer 的逐行移植，含实体解码，不依赖 DOMParser，Node / SSR / BFF 行为一致）；
 * 纯文本口径是更早的简化扫描（注释一律违规，不需要找注释结尾），保持原样。
 */

/** 命中的违规点；报错文案由调用方按 kind/name 做 i18n，这里不出文案 */
export interface HtmlViolation {
  /**
   * tag：标签（纯文本里的伪装标签，或富文本里的脚本类标签）；comment：注释/声明（仅纯文本）；
   * attr：不允许的属性（on*、srcdoc、formaction、meta refresh）；protocol：URL 属性用了 javascript: / vbscript: / data: 协议；
   * duplicate：同一标签里属性名重复；unclosed：文本末尾写到一半的标签（仅富文本）
   */
  kind: 'tag' | 'comment' | 'attr' | 'protocol' | 'duplicate' | 'unclosed';
  /** tag / unclosed：小写标签名；comment：固定 `!--`；attr / protocol / duplicate：`tag[attr]`（duplicate 的 attr 是第一个重复出现的属性名） */
  name: string;
  /** 仅 duplicate：违规所在的标签名（name 是 `tag[attr]`，调用方只想提示标签时用它，不必拆 name） */
  tag?: string;
}

// ---------------------------------------------------------------------------
// 常量（镜像 constants.go / rich.go / notification/link.go）
// ---------------------------------------------------------------------------

/** constants.go knownHTMLElements：纯文本里只有标签名落在这里才按“真标签”拦，List<String> 之类放行 */
const KNOWN_HTML_ELEMENTS: ReadonlySet<string> = new Set(
  `a abbr acronym address applet area article aside audio b base basefont bdi bdo bgsound big blink blockquote body br button
canvas caption center cite code col colgroup command content data datalist dd del details dfn dialog dir div dl dt element em
embed fieldset figcaption figure font footer form frame frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe image img
input ins isindex kbd keygen label legend li link listing main map mark marquee math menu menuitem meta meter multicol nav nextid
nobr noembed noframes noscript object ol optgroup option output p param picture plaintext pre progress q rb rp rt rtc ruby s
samp script search section select shadow slot small source spacer span strike strong style sub summary sup svg table tbody td
template textarea tfoot th thead time title tr track tt u ul var video wbr xmp`.split(/\s+/)
);

const DANGEROUS_SCHEMES: readonly string[] = ['javascript', 'data', 'vbscript'];
/** notification/constants.go LinkMaxLength：/ 开头的相对路径按符文数计的长度上限（https / mailto 不受限） */
const RELATIVE_LINK_MAX_LENGTH = 500;
const HTTPS_PREFIX = 'https://';
const MAILTO_PREFIX = 'mailto:';

/** Go unicode.IsSpace 口径的空白（含 U+0085、U+00A0，不含 U+FEFF） */
const SPACE_CLASS = '\\u0000-\\u0020\\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const LEADING_STRIP = new RegExp(`^[${SPACE_CLASS}]+`);
/** Go strings.TrimSpace 口径（unicode.IsSpace）：含 U+0085、U+00A0，不含 U+FEFF；和 JS String.trim 恰好相反（trim 吞 U+FEFF、不吞 U+0085） */
const GO_SPACE_CLASS = '\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const GO_TRIM = new RegExp(`^[${GO_SPACE_CLASS}]+|[${GO_SPACE_CLASS}]+$`, 'g');
const goTrimSpace = (value: string): string => value.replace(GO_TRIM, '');
/** rich.go hrefHasForbiddenChar：反斜杠、空白、控制（Cc）、不可见格式字符（Cf，零宽空格 / BOM） */
const HREF_FORBIDDEN_CHARS = /[\\\p{White_Space}\p{Cc}\p{Cf}]/u;
/** Go url.Parse 对 path / fragment 里的坏百分号编码报错（query 不查） */
const BAD_PERCENT_ESCAPE = /%(?![0-9A-Fa-f]{2})/;

// ---------------------------------------------------------------------------
// 值规则（后端 rich.go）
// ---------------------------------------------------------------------------

/** 先剥首部空白/控制、去掉 \t\n\r，再看是否以危险协议开头（java\tscript: 也算 javascript:）；只给 isAllowedRichTextHref 用，富文本预检用 findDangerousScheme */
function hasDangerousScheme(raw: string): boolean {
  const cleaned = raw
    .replace(LEADING_STRIP, '')
    .replace(/[\t\n\r]/g, '')
    .toLowerCase();
  return DANGEROUS_SCHEMES.some((scheme) => cleaned.startsWith(`${scheme}:`));
}

/** 对应 Go url.Parse 在 https:// 绝对地址上会拒的情形 + checkHref 要求的“有主机、无 userinfo”；主机字符集的细枝末节交给后端 */
function isWellFormedHttpsUrl(raw: string): boolean {
  const hashAt = raw.indexOf('#');
  const beforeHash = hashAt < 0 ? raw : raw.slice(0, hashAt);
  const fragment = hashAt < 0 ? '' : raw.slice(hashAt + 1);
  const queryAt = beforeHash.indexOf('?');
  const hierarchical = queryAt < 0 ? beforeHash : beforeHash.slice(0, queryAt);
  if (BAD_PERCENT_ESCAPE.test(hierarchical) || BAD_PERCENT_ESCAPE.test(fragment)) return false;

  const afterScheme = hierarchical.slice(HTTPS_PREFIX.length);
  const slashAt = afterScheme.indexOf('/');
  let host = slashAt < 0 ? afterScheme : afterScheme.slice(0, slashAt);
  if (host.includes('@')) return false;
  if (host.startsWith('[')) {
    const close = host.indexOf(']');
    if (close < 0 || !/^(?::\d*)?$/.test(host.slice(close + 1))) return false;
    host = host.slice(1, close);
  } else {
    const colon = host.lastIndexOf(':');
    if (colon >= 0) {
      if (!/^:\d*$/.test(host.slice(colon))) return false;
      host = host.slice(0, colon);
    }
  }
  return host !== '';
}

/**
 * 编辑器链接弹窗 / 按钮链接用的 href 判定（旧富文本白名单口径 rich.go checkHref 留下来的）：空值（无跳转）、/ 开头的站内相对路径（拒 //、/\、点段逃逸，≤500 字符）、
 * 任意主机的 https://（不含 userinfo、必须有主机）、mailto:。javascript/data/vbscript、http 等其余协议、
 * 含空白/控制/不可见字符/反斜杠的值一律拒。不做 trim：和后端一样，前后带空格就是违规；编辑器链接弹窗自己先 trim。
 */
export function isAllowedRichTextHref(href: string): boolean {
  if (hasDangerousScheme(href)) return false;
  if (href === '') return true;
  if (href.startsWith('/')) return [...href].length <= RELATIVE_LINK_MAX_LENGTH && isSafeRelativePath(href);
  if (HREF_FORBIDDEN_CHARS.test(href)) return false;
  const lower = href.toLowerCase();
  if (lower.startsWith(HTTPS_PREFIX)) return isWellFormedHttpsUrl(href);
  return lower.startsWith(MAILTO_PREFIX) && href.length > MAILTO_PREFIX.length;
}

// ---------------------------------------------------------------------------
// Tokenizer（镜像 golang.org/x/net/html 的标签边界与属性解析，htmlguard.go walk）
// ---------------------------------------------------------------------------

interface TagAttr {
  key: string;
  /** 原始值（未解码实体）；纯文本口径只看是否为空 */
  val: string;
}

interface ParsedTag {
  name: string;
  attrs: TagAttr[];
}

/**
 * 标签类 token。dup 是同一标签里重复出现的第一个属性名（小写，空串 = 没有重复），由 attrscan.go 同款的原文扫描得到（duplicateAttr）：
 * 后端 Tokenizer 对重复属性只保留第一个，而“后一个生效”的解析器会拿后一个值（`<a href="https://ok" href="javascript:1">`），所以重复属性一律拒。
 * 结束标签也算（`</a href href>`）；两种口径一致。
 */
interface TagToken extends ParsedTag {
  dup: string;
}

interface Rules {
  /** 开始/自闭合/结束标签；结束标签的属性后端也不读，attrs 恒为空 */
  tag(token: TagToken): HtmlViolation | null;
  /**
   * 文本在标签中途结束（如 `<img src=x`）：浏览器会丢弃，但服务端拼模板时后面的内容会被吞进属性里。
   * raw 是残片原文（以 `<` 开头），纯文本口径要从里面找 on* 属性名。
   */
  unclosed(name: string, raw: string): HtmlViolation | null;
}

const COMMENT_VIOLATION: HtmlViolation = { kind: 'comment', name: '!--' };
const isAsciiLetter = (c: string | undefined): boolean => c !== undefined && /^[A-Za-z]$/.test(c);

/** htmlguard.go partialTagName：残片的标签名（`</b` 和 `<b x` 都得到 b），遇到空白、/、>、= 结束 */
function partialTagName(raw: string): string {
  const body = raw.replace(/^</, '').replace(/^\//, '');
  const end = body.search(/[ \t\r\n\f/>=]/);
  return asciiLower(end < 0 ? body : body.slice(0, end));
}

/** 读一个标签：text[nameStart] 是标签名首字母；到 EOF 还没遇到 `>` 返回 null（unclosed） */
function readTag(text: string, nameStart: number): { token: ParsedTag; next: number } | null {
  const n = text.length;
  let i = nameStart;
  while (i < n && !isTagSpace(text[i]) && text[i] !== '/' && text[i] !== '>') i++;
  const token: ParsedTag = { name: asciiLower(text.slice(nameStart, i)), attrs: [] };
  for (;;) {
    while (i < n && isTagSpace(text[i])) i++;
    if (i >= n) return null;
    if (text[i] === '>') return { token, next: i + 1 };
    if (text[i] === '/') {
      i++;
      continue;
    }
    // 属性名：开头的 `=` 算名字的一部分（WHATWG），之后遇到空白 / `/` / `>` / `=` 结束
    const keyStart = i;
    if (text[i] === '=') i++;
    while (i < n && !isTagSpace(text[i]) && text[i] !== '/' && text[i] !== '>' && text[i] !== '=') i++;
    const key = asciiLower(text.slice(keyStart, i));
    let j = i;
    while (j < n && isTagSpace(text[j])) j++;
    let val = '';
    if (j < n && text[j] === '=') {
      j++;
      while (j < n && isTagSpace(text[j])) j++;
      if (j >= n) return null;
      const quote = text[j];
      if (quote === '"' || quote === "'") {
        const close = text.indexOf(quote, j + 1);
        if (close < 0) return null;
        val = text.slice(j + 1, close);
        i = close + 1;
      } else if (quote === '>') {
        i = j;
      } else {
        let k = j;
        while (k < n && !isTagSpace(text[k]) && text[k] !== '>') k++;
        if (k >= n) return null;
        val = text.slice(j, k);
        i = k;
      }
    } else {
      i = j;
    }
    // 后端只保存非空属性名
    if (key !== '') token.attrs.push({ key, val });
  }
}

/** attrscan.go skipAttrValue：从 `=` 之后（空白已跳过）走过属性值，返回值之后的位置；引号值走到配对引号，无引号值走到空白或 `>` */
function skipAttrValue(raw: string, from: number): number {
  const n = raw.length;
  let i = from;
  if (i >= n || raw[i] === '>') return i;
  const quote = raw[i];
  if (quote === "'" || quote === '"') {
    i++;
    while (i < n && raw[i] !== quote) i++;
    return i < n ? i + 1 : i;
  }
  i++;
  while (i < n && !isTagSpace(raw[i]) && raw[i] !== '>') i++;
  return i;
}

/**
 * attrscan.go rawAttrNames：标签原文（`<a href=x>`、`</a>`、未闭合残片 `<img src=x`）里依次出现的全部属性名，
 * 小写、保留重复项、跳过空名。注意标签名只到空白 / `/` / `>` 为止（不含 `=`，与 partialTagName 不同），属性名开头的 `=` 算名字的一部分。
 */
function rawAttrNames(raw: string): string[] {
  const n = raw.length;
  let i = raw[1] === '/' ? 2 : 1; // 跳过开头的 `<`（和结束标签的 `/`）
  while (i < n) {
    const c = raw[i];
    if (isTagSpace(c)) {
      i++; // 标签名后的第一个空白连同它一起吞掉
      break;
    }
    if (c === '/' || c === '>') break;
    i++;
  }
  const skipSpace = (): void => {
    while (i < n && isTagSpace(raw[i])) i++;
  };
  const names: string[] = [];
  skipSpace();
  while (i < n && raw[i] !== '>') {
    const start = i;
    while (i < n) {
      const c = raw[i];
      if (c === '=' && i === start) {
        i++;
        continue;
      }
      if (c === '=' || c === '/' || c === '>' || isTagSpace(c)) break;
      i++;
    }
    const key = raw.slice(start, i);
    skipSpace();
    if (i < n) {
      if (raw[i] === '/') {
        i++;
      } else if (raw[i] === '=') {
        i++;
        skipSpace();
        i = skipAttrValue(raw, i);
      }
    }
    if (key !== '') names.push(asciiLower(key));
    skipSpace();
  }
  return names;
}

/** attrscan.go duplicateAttr：标签原文里第一个重复出现的属性名（小写），没有返回空串 */
function duplicateAttr(raw: string): string {
  const seen = new Set<string>();
  for (const name of rawAttrNames(raw)) {
    if (seen.has(name)) return name;
    seen.add(name);
  }
  return '';
}

/** htmlguard.go hasEventAttrName：标签原文（含未闭合残片）里是否有以 on 开头的属性名 */
function hasEventAttrName(raw: string): boolean {
  return rawAttrNames(raw).some((name) => name.startsWith('on'));
}

/** 按文档顺序返回第一个违规；注释、声明（<!、<?）、`</>`、`</ x>` 在两种口径下都是违规，不需要找到它的结尾 */
function scan(text: string, rules: Rules): HtmlViolation | null {
  const n = text.length;
  let pos = 0;
  for (;;) {
    const lt = text.indexOf('<', pos);
    if (lt < 0 || lt + 1 >= n) return null;
    const c = text[lt + 1];
    let nameStart: number;
    let closing = false;
    if (c === '!' || c === '?') return COMMENT_VIOLATION;
    if (c === '/') {
      if (lt + 2 >= n) return null; // 文本末尾的 `</` 是文字
      if (!isAsciiLetter(text[lt + 2])) return COMMENT_VIOLATION;
      nameStart = lt + 2;
      closing = true;
    } else if (isAsciiLetter(c)) {
      nameStart = lt + 1;
    } else {
      pos = lt + 1; // `a < b`、`<30`、`a<-b`：不是标签，是文字
      continue;
    }
    const parsed = readTag(text, nameStart);
    if (!parsed) {
      const raw = text.slice(lt);
      const violation = rules.unclosed(partialTagName(raw), raw);
      if (violation) return violation;
      return null;
    }
    // 结束标签的属性 Tokenizer 不暴露（attrs 恒空），但重复属性按原文扫，结束标签同样算
    const { name, attrs } = parsed.token;
    const dup = duplicateAttr(text.slice(lt, parsed.next));
    const violation = rules.tag({ name, attrs: closing ? [] : attrs, dup });
    if (violation) return violation;
    pos = parsed.next;
  }
}

// ---------------------------------------------------------------------------
// 两种口径
// ---------------------------------------------------------------------------

/** htmlguard.go isKnownElement：已知元素，或含连字符的小写名（自定义元素） */
function isKnownElement(name: string): boolean {
  if (KNOWN_HTML_ELEMENTS.has(name)) return true;
  return name !== '' && name.includes('-') && /^[a-z]/.test(name) && !/[,;:()<>"'`]/.test(name);
}

/** 重复属性的违规点，纯文本与富文本口径一致（DetailDuplicateAttr） */
const duplicateViolation = (tag: string, dup: string): HtmlViolation => ({
  kind: 'duplicate',
  name: `${tag}[${dup}]`,
  tag,
});

const plainRules: Rules = {
  tag({ name, attrs, dup }) {
    if (dup) return duplicateViolation(name, dup);
    if (isKnownElement(name)) return { kind: 'tag', name };
    // 未知标签名按文字放行，但带事件属性或属性赋值的像是在伪装成标记（<foo onclick=1>），不放行
    if (attrs.some((attr) => attr.val !== '' || attr.key.startsWith('on'))) return { kind: 'tag', name };
    return null;
  },
  // 残片只有“标签名是已知元素”或“出现 on 开头的属性名”才算标签：`x<y and a=b` 是普通的比较式文字，放行
  unclosed(name, raw) {
    return isKnownElement(name) || hasEventAttrName(raw) ? { kind: 'tag', name } : null;
  },
};

/**
 * 纯文本字段（标题、按钮文案、Inbox/Email 主题、工作区名等）里不允许出现 HTML：
 * 遇到第一个已知元素名的标签、注释/声明、同名属性重复的标签、像标签的未闭合残片即违规（htmlguard.go CheckPlainText）。
 * `a < b`、`<30`、`x<y`、`x<y and a=b`（未闭合，但 y 不是元素、也没有 on* 属性）、`List<String>`（string 不是 HTML 元素）、`&lt;b&gt;`、
 * `email <a@b.com>`（未知标签名且无属性）都放行；
 * `<foo bar=1>`、`<my-el>`、`<foo a a>`（重复属性）、`<img src=x`（未闭合的已知元素）、`<foo onclick=1`（未闭合带 on* 属性）、`if a<b then`（未闭合的 <b）拒绝。
 */
export function findPlainTextHtml(text: string): HtmlViolation | null {
  return scan(text, plainRules);
}

// ---------------------------------------------------------------------------
// 富文本口径：只拦可执行内容（后端 rich.go / constants.go，2026-11-03）
// ---------------------------------------------------------------------------

/** constants.go richForbiddenTags：能执行脚本、嵌入外部文档 / 插件、提交表单、改写页面基准地址的元素 */
const RICH_FORBIDDEN_TAGS: ReadonlySet<string> = new Set(
  `script noscript iframe frame frameset object embed applet form svg math template base`.split(' ')
);
/** constants.go urlAttrs：值是 URL 的属性，协议为 javascript: / vbscript: / data: 的一律拒 */
const RICH_URL_ATTRS: ReadonlySet<string> = new Set([
  'href',
  'src',
  'action',
  'background',
  'poster',
  'cite',
  'longdesc',
  'xlink:href',
  'data',
]);
const EVENT_ATTR_PREFIX = 'on';
const ATTR_SRCDOC = 'srcdoc';
const ATTR_FORMACTION = 'formaction';
const ATTR_HTTP_EQUIV = 'http-equiv';
const TAG_META = 'meta';
const META_REFRESH = 'refresh';
/** rich.go dangerousScheme 去掉的字符：ASCII 空白与控制（<= U+0020、DEL）以及 Go unicode.IsSpace 的其余空白 */
const SCHEME_STRIP_CHARS = /[\u0000-\u0020\u007f\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/g;

/**
 * rich.go dangerousScheme：URL 命中的危险协议名，没有返回空串。按浏览器 URL 解析口径去掉所有空白和控制字符
 * （前导空白、java\tscript: 里的制表符换行都算）并转小写；实体已由 Tokenizer 解码。
 * Go 的 ToLower 逐个码点转换，把 U+0130（İ）变成 i；JS 的 toLowerCase 会变成 i + 组合点，所以先单独换掉。
 */
function findDangerousScheme(raw: string): string {
  const cleaned = raw
    .replace(SCHEME_STRIP_CHARS, '')
    .replace(/\u0130/g, 'i')
    .toLowerCase();
  return DANGEROUS_SCHEMES.find((scheme) => cleaned.startsWith(`${scheme}:`)) ?? '';
}

/** rich.go isRichSensitiveAttr：属性名本身会被 checkRichAttr 检查（事件、URL 类、srcdoc、formaction、http-equiv） */
const isRichSensitiveAttr = (key: string): boolean =>
  key.startsWith(EVENT_ATTR_PREFIX) ||
  RICH_URL_ATTRS.has(key) ||
  key === ATTR_SRCDOC ||
  key === ATTR_FORMACTION ||
  key === ATTR_HTTP_EQUIV;

/**
 * rich.go `strings.EqualFold(strings.TrimSpace(val), "refresh")`：Go 的 EqualFold 按 Unicode 简单折叠，
 * "refresh" 里的 s 还能匹配 U+017F（长 s）；其余字母没有 ASCII 以外的折叠项。
 */
const isMetaRefreshValue = (val: string): boolean =>
  goTrimSpace(val)
    .replace(/\u017f/g, 's')
    .toLowerCase() === META_REFRESH;

/** rich.go checkRichAttr：判定顺序与后端一致（事件属性 → srcdoc/formaction → meta refresh → URL 属性） */
function checkRichAttr(tag: string, key: string, val: string): HtmlViolation | null {
  const name = `${tag}[${key}]`;
  if (key.startsWith(EVENT_ATTR_PREFIX) || key === ATTR_SRCDOC || key === ATTR_FORMACTION)
    return { kind: 'attr', name };
  if (key === ATTR_HTTP_EQUIV && tag === TAG_META) {
    return isMetaRefreshValue(val) ? { kind: 'attr', name: `${tag}[${key}=${META_REFRESH}]` } : null;
  }
  if (RICH_URL_ATTRS.has(key) && findDangerousScheme(val)) return { kind: 'protocol', name };
  return null;
}

/**
 * 富文本字段：只拦「能执行」的内容，其余一律放行（htmlguard.go CheckRichHTML）。拒绝：
 * - 标签 script / noscript / iframe / frame / frameset / object / embed / applet / form / svg / math / template / base；
 * - 属性 on*（任何以 on 开头的）、srcdoc、formaction、`<meta http-equiv=refresh>`；
 * - href / src / action / background / poster / cite / longdesc / xlink:href / data 的值（实体解码、去空白和控制字符、转小写后）
 *   以 javascript: / vbscript: / data: 开头；
 * - 同一标签里属性重复，且「第一个重复的属性」是上面这几类之一（style、width 之类重复无害，放行）；
 * - 文本末尾写到一半的标签（`<script src=x`、`<a href="https://x"`），任何残片都拒。
 * 整页邮件 HTML（doctype、meta、style / link 元素、table 系属性、注释、Outlook 条件注释）、http 链接、不成对闭合全部放行。
 * 按文档顺序返回第一个违规，没有返回 null。
 */
export function findExecutableRichHtml(html: string): HtmlViolation | null {
  return findInHtmlTags<HtmlViolation>(
    html,
    ({ raw, name, attrs }) => {
      if (RICH_FORBIDDEN_TAGS.has(name)) return { kind: 'tag', name };
      // Tokenizer 对重复属性只保留第一个，所以重复项要按原文另扫；只有重复的是敏感属性才拒
      const dup = duplicateAttr(raw);
      if (dup && isRichSensitiveAttr(dup)) return duplicateViolation(name, dup);
      for (const { key, val } of attrs) {
        const violation = checkRichAttr(name, key, val);
        if (violation) return violation;
      }
      return null;
    },
    // 残片标签名只用于提示；后端这里用 Unicode 感知的 strings.ToLower（U+0130 → i，开尔文符号 → k），partialTagName 只折叠 ASCII
    (raw) => ({
      kind: 'unclosed',
      name: partialTagName(raw)
        .replace(/\u0130/g, 'i')
        .toLowerCase(),
    })
  );
}
