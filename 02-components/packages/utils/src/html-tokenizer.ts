/**
 * golang.org/x/net/html（v0.56.0）Tokenizer 的标签边界移植，给 html-guard.ts 的富文本口径（后端 htmlguard.CheckRichHTML）用。
 *
 * 为什么不用 DOMParser / 正则：后端按 Tokenizer 的 token 流判定，不建 DOM 树。注释、doctype、`<style>` / `<textarea>` / `<title>` 这类
 * 原始文本元素的内容，决定了"哪里是标签"——`<!-- <script> -->`、`<style>a<script>b</style>` 里的 script 对后端不是标签，
 * 末尾写到一半的 `<img src=x` 对 DOMParser 会被悄悄丢掉。边界对不齐，预检就会和后端一个放行一个拒绝。
 *
 * 只移植判定用得到的部分（token.go 的 Next / readStartTag / readTag / readTagName / readTagAttrKey / readTagAttrVal /
 * readRawOrRCDATA / readRawEndTag / readComment / readMarkupDeclaration / readUntilCloseAngle，escape.go 的属性值实体解码）：
 * - 不产出文本 token（调用方只关心标签）。
 * - 不移植 readScript：富文本口径下 `<script` 开始标签一进来调用方就中止，永远走不到 script 的原始文本；
 *   万一调用方不中止，script 之后的内容当作原始文本整段跳过（宁可漏看也不乱切）。
 * - `<![CDATA[` 按后端默认（AllowCDATA=false）当作 bogus comment，到下一个 `>` 结束；doctype 与 bogus comment 的结尾规则相同，合并处理。
 * 后端换 x/net 版本或 Tokenizer 行为变化时，这里要重新对照 token.go / escape.go 并重跑差分对拍。
 *
 * 输入按 UTF-16 码元逐个扫：Tokenizer 的分隔符全是 ASCII，非 ASCII 字符对边界没有影响，和按 UTF-8 字节扫等价。
 */

export interface HtmlTagAttr {
  /** 小写（仅折叠 ASCII 大写）、NUL 已换成 U+FFFD */
  key: string;
  /** 已按 Tokenizer 口径解码实体、换行统一为 \n、NUL 换成 U+FFFD；命名实体只内置会影响 URL 协议 / 空白判定的一小批，见 ATTR_ENTITIES */
  val: string;
}

export interface HtmlTagToken {
  /** 标签原文（`<a href=x>`、`</a>`），重复属性要按原文扫（Tokenizer 对重复属性只保留第一个） */
  raw: string;
  /** 小写（仅折叠 ASCII 大写）、NUL 已换成 U+FFFD */
  name: string;
  /** 开始 / 自闭合标签的属性：同名只留第一个、空名跳过；结束标签恒为空（Tokenizer 不暴露结束标签的属性） */
  attrs: readonly HtmlTagAttr[];
}

/** Tokenizer 的标签内空白：空格 \n \r \t \f */
export const isTagSpace = (c: string): boolean => c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\f';
/** Tokenizer 的 lower：只折叠 ASCII 大写，不做 Unicode 折叠 */
export const asciiLower = (s: string): string => s.replace(/[A-Z]/g, (c) => c.toLowerCase());
const isAsciiLetter = (c: string): boolean => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
const isAsciiAlnum = (c: string): boolean => isAsciiLetter(c) || (c >= '0' && c <= '9');

/** readStartTag：开始标签名落在这里，紧随其后的内容按原始文本 / RCDATA 处理，直到对应的结束标签 */
const RAW_TEXT_TAGS: ReadonlySet<string> = new Set([
  ...['iframe', 'noembed', 'noframes', 'noscript', 'plaintext', 'script', 'style', 'textarea', 'title', 'xmp'],
]);

// ---------------------------------------------------------------------------
// 属性值实体解码（escape.go unescape，attribute=true）
// ---------------------------------------------------------------------------

/**
 * escape.go replacementTable：数字实体 &#128;–&#159; 按 Windows-1252 换成对应字符。
 * 要紧的是 0x85：它本是 Unicode 空白（NEL），被换成 U+2026（…）之后不再是空白。
 */
const WINDOWS_1252: readonly number[] = [
  ...[0x20ac, 0x0081, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152],
  ...[0x008d, 0x017d, 0x008f, 0x0090, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122],
  ...[0x0161, 0x203a, 0x0153, 0x009d, 0x017e, 0x0178],
];

/**
 * 命名实体表（entity.go 的 2138 项里筛出的子集）。调用方对解码后的值只做两种判定：去掉空白 / 控制字符后看协议前缀、
 * 去首尾空白后与 "refresh" 比较。所以只有解码结果是「会被去掉的空白」「协议字母」「冒号」的实体需要精确还原（已核对：
 * 没有任何命名实体解码成 ASCII 字母，唯一的字母相关项是 Idot → U+0130，Go 的 ToLower 把它变成 i）。
 * 其余实体解码出的是别的字符，和保持原样（`&` 开头）在这两种判定里等价：都在同一个位置让前缀匹配 / 全串相等失败。
 * 键含分号；`nbsp` 无分号形式是 HTML 遗留写法，表里单独有一项。entity2（双码点）里只有 ThickSpace 相关。
 * 差分对拍把 entity.go 全部键都当前缀喂过一遍，用来证明这个裁剪不改变结论。
 */
const ATTR_ENTITIES: ReadonlyMap<string, string> = new Map<string, string>([
  ['Tab;', '\t'],
  ['NewLine;', '\n'],
  ['colon;', ':'],
  ['Idot;', '\u0130'],
  ['nbsp;', '\u00a0'],
  ['nbsp', '\u00a0'],
  ['NonBreakingSpace;', '\u00a0'],
  ['ensp;', '\u2002'],
  ['emsp;', '\u2003'],
  ['emsp13;', '\u2004'],
  ['emsp14;', '\u2005'],
  ['numsp;', '\u2007'],
  ['puncsp;', '\u2008'],
  ['thinsp;', '\u2009'],
  ['ThinSpace;', '\u2009'],
  ['hairsp;', '\u200a'],
  ['VeryThinSpace;', '\u200a'],
  ['MediumSpace;', '\u205f'],
  ['ThickSpace;', '\u205f\u200a'],
]);

/** escape.go unescapeEntity：s[at] 是 `&`；不是实体返回 null（调用方原样保留 `&`），否则返回替换文本与消耗的长度 */
function unescapeEntity(s: string, at: number): { text: string; length: number } | null {
  const n = s.length;
  let i = at + 1;
  if (i >= n) return null;

  if (s[i] === '#') {
    if (n - at <= 2) return null; // 至少要有 "&#."
    i++;
    const hex = s[i] === 'x' || s[i] === 'X';
    if (hex) i++;
    const digitsStart = i;
    let x = 0;
    for (; i < n; i++) {
      const code = s.charCodeAt(i);
      let digit: number;
      if (code >= 0x30 && code <= 0x39) digit = code - 0x30;
      else if (hex && code >= 0x61 && code <= 0x66) digit = code - 0x61 + 10;
      else if (hex && code >= 0x41 && code <= 0x46) digit = code - 0x41 + 10;
      else break;
      // 超过 U+10FFFF 后不再累加，防止数值溢出（与 Go 同一处饱和）
      if (x <= 0x10ffff) x = (hex ? 16 : 10) * x + digit;
    }
    if (i === digitsStart) return null; // 一个数字都没匹配上
    if (i < n && s[i] === ';') i++;
    let codePoint = x;
    if (codePoint >= 0x80 && codePoint <= 0x9f) codePoint = WINDOWS_1252[codePoint - 0x80];
    else if (codePoint === 0 || (codePoint >= 0xd800 && codePoint <= 0xdfff) || codePoint > 0x10ffff)
      codePoint = 0xfffd;
    return { text: String.fromCodePoint(codePoint), length: i - at };
  }

  // 命名实体：吃掉字母数字，再吃一个可选的分号
  while (i < n && isAsciiAlnum(s[i])) i++;
  if (i < n && s[i] === ';') i++;
  const name = s.slice(at + 1, i);
  if (name === '') return null;
  // 属性值里没有分号、后面紧跟 `=` 的不当实体（`?a=1&b=2` 里的 `&b=`），WHATWG 的历史兼容规则
  if (!name.endsWith(';') && i < n && s[i] === '=') return null;
  const text = ATTR_ENTITIES.get(name);
  return text === undefined ? null : { text, length: i - at };
}

/** escape.go unescape(b, attribute=true) */
function unescapeAttrValue(value: string): string {
  let at = value.indexOf('&');
  if (at < 0) return value;
  let out = value.slice(0, at);
  while (at < value.length) {
    if (value[at] !== '&') {
      const next = value.indexOf('&', at);
      const end = next < 0 ? value.length : next;
      out += value.slice(at, end);
      at = end;
      continue;
    }
    const entity = unescapeEntity(value, at);
    if (entity === null) {
      out += '&';
      at++;
    } else {
      out += entity.text;
      at += entity.length;
    }
  }
  return out;
}

/** token.go convertNewlines：\r\n 和单独的 \r 都变成 \n */
const convertNewlines = (s: string): string => (s.includes('\r') ? s.replace(/\r\n?/g, '\n') : s);
/** token.go TagName / TagAttr：NUL 换成 U+FFFD */
const replaceNul = (s: string): string => (s.includes('\0') ? s.replace(/\0/g, '�') : s);

// ---------------------------------------------------------------------------
// Tokenizer
// ---------------------------------------------------------------------------

type Span = readonly [start: number, end: number];

/**
 * 按 Tokenizer 的 token 流逐个检查标签（开始、自闭合、结束）。
 * - onTag 返回非 null 就中止，findInHtmlTags 返回该值（后端 walk 的 visit 返回 true）。
 * - 文本末尾写到一半的标签（`<img src=x`、`</a`）调用 onUnclosed(原文)，其返回值即最终结果（Tokenizer 到此为止，后面没有 token）。
 * - 注释、doctype、`<?...>`、`</ ...>`、原始文本元素的内容都不产出标签，但会按 Tokenizer 的规则跳过，以保证边界和后端一致。
 */
export function findInHtmlTags<T>(
  html: string,
  onTag: (tag: HtmlTagToken) => T | null,
  onUnclosed: (raw: string) => T | null
): T | null {
  const n = html.length;
  let pos = 0; // Tokenizer 的 z.raw.end
  let eof = false; // Tokenizer 的 z.err != nil（只会是 io.EOF）
  let rawTag = ''; // 非空：下一个 token 是这个元素的原始文本

  const readByte = (): string => {
    if (pos >= n) {
      eof = true;
      return '';
    }
    return html[pos++];
  };

  const skipWhiteSpace = (): void => {
    if (eof) return;
    for (;;) {
      const c = readByte();
      if (eof) return;
      if (!isTagSpace(c)) {
        pos--;
        return;
      }
    }
  };

  /** 第一个标签名字符（`<` 之后的字母）已读过；到空白 / `/` / `>` 为止。注意 `=` 不结束标签名 */
  const readTagName = (): Span => {
    const start = pos - 1;
    for (;;) {
      const c = readByte();
      if (eof) return [start, pos];
      if (isTagSpace(c)) return [start, pos - 1];
      if (c === '/' || c === '>') {
        pos--;
        return [start, pos];
      }
    }
  };

  const readTagAttrKey = (): Span => {
    const start = pos;
    for (;;) {
      const c = readByte();
      if (eof) return [start, pos];
      // WHATWG 13.2.5.32：属性名开头的 `=` 算名字的一部分
      if (c === '=' && start + 1 === pos) continue;
      if (c === '=' || c === '/' || c === '>' || isTagSpace(c)) {
        pos--;
        return [start, pos];
      }
    }
  };

  const readTagAttrVal = (): Span => {
    let start = pos;
    const end = pos;
    skipWhiteSpace();
    if (eof) return [start, end];
    let c = readByte();
    if (eof) return [start, end];
    if (c === '/') return [start, end]; // WHATWG 13.2.5.34：进入自闭合状态
    if (c !== '=') {
      pos--;
      return [start, end];
    }
    skipWhiteSpace();
    if (eof) return [start, end];
    const quote = readByte();
    if (eof) return [start, end];
    if (quote === '>') {
      pos--;
      return [start, end];
    }
    if (quote === '"' || quote === "'") {
      start = pos;
      for (;;) {
        c = readByte();
        if (eof) return [start, pos];
        if (c === quote) return [start, pos - 1];
      }
    }
    start = pos - 1;
    for (;;) {
      c = readByte();
      if (eof) return [start, pos];
      if (isTagSpace(c)) return [start, pos - 1];
      if (c === '>') {
        pos--;
        return [start, pos];
      }
    }
  };

  /** 读标签的名字和属性；写到一半碰到 EOF 返回 null（Tokenizer 的 ErrorToken） */
  const readTag = (saveAttr: boolean): { name: Span; attrs: Array<{ key: Span; val: Span }> } | null => {
    const name = readTagName();
    const attrs: Array<{ key: Span; val: Span }> = [];
    const seen = new Set<string>();
    skipWhiteSpace();
    if (eof) return null;
    for (;;) {
      const c = readByte();
      if (eof || c === '>') break;
      pos--;
      const key = readTagAttrKey();
      const val = readTagAttrVal();
      const lowered = asciiLower(html.slice(key[0], key[1]));
      // 只保存非空名字、且此前没出现过的属性（重复的由调用方按原文另扫）
      if (saveAttr && key[0] !== key[1] && !seen.has(lowered)) {
        seen.add(lowered);
        attrs.push({ key, val });
      }
      skipWhiteSpace();
      if (eof) break;
    }
    return eof ? null : { name, attrs };
  };

  const buildToken = (start: number, tag: NonNullable<ReturnType<typeof readTag>>): HtmlTagToken => ({
    raw: html.slice(start, pos),
    name: asciiLower(replaceNul(html.slice(tag.name[0], tag.name[1]))),
    attrs: tag.attrs.map(({ key, val }) => ({
      key: asciiLower(replaceNul(html.slice(key[0], key[1]))),
      val: unescapeAttrValue(convertNewlines(replaceNul(html.slice(val[0], val[1])))),
    })),
  });

  const readUntilCloseAngle = (): void => {
    for (;;) {
      const c = readByte();
      if (eof || c === '>') return;
    }
  };

  /** token.go readComment：`<!--` 已读过。`-->`、`--!>`，以及 `<!-->` / `<!--->` 这类开头就关闭的写法都结束注释 */
  const readComment = (): void => {
    let dashCount = 0;
    let beginning = true;
    for (;;) {
      let c = readByte();
      if (eof) return;
      if (c === '-') {
        dashCount++;
        continue;
      }
      if (c === '>' && (dashCount >= 2 || beginning)) return;
      if (c === '!' && dashCount >= 2) {
        c = readByte();
        if (eof || c === '>') return;
        if (c === '-') {
          dashCount = 1;
          beginning = false;
          continue;
        }
      }
      dashCount = 0;
      beginning = false;
    }
  };

  /** token.go readMarkupDeclaration：`<!` 已读过。`<!--` 是注释；doctype 和 bogus comment（含 `<![CDATA[`）都到下一个 `>` 为止 */
  const readMarkupDeclaration = (): void => {
    const first = readByte();
    if (eof) return;
    const second = readByte();
    if (eof) return;
    if (first === '-' && second === '-') {
      readComment();
      return;
    }
    pos -= 2;
    readUntilCloseAngle();
  };

  /** token.go readRawEndTag：`</` 已读过；是 `</rawTag` + 空白 / `/` / `>` 就退回到 `<` 之前返回 true */
  const readRawEndTag = (tag: string): boolean => {
    for (const expected of tag) {
      const c = readByte();
      if (eof) return false;
      if (c !== expected && c !== expected.toUpperCase()) {
        pos--;
        return false;
      }
    }
    const c = readByte();
    if (eof) return false;
    if (isTagSpace(c) || c === '/' || c === '>') {
      pos -= 3 + tag.length;
      return true;
    }
    pos--;
    return false;
  };

  /** token.go readRawOrRCDATA / plaintext：读到对应的结束标签之前（plaintext 读到 EOF）都是文本 */
  const skipRawText = (): void => {
    const tag = rawTag;
    rawTag = '';
    if (tag === 'plaintext' || tag === 'script') {
      pos = n;
      eof = true;
      return;
    }
    for (;;) {
      let c = readByte();
      if (eof) return;
      if (c !== '<') continue;
      c = readByte();
      if (eof) return;
      if (c !== '/') {
        pos--;
        continue;
      }
      if (readRawEndTag(tag) || eof) return;
    }
  };

  for (;;) {
    if (eof) return null; // ErrorToken：输入读完了，没有写到一半的标签
    if (rawTag !== '') skipRawText();
    if (eof) return null;

    // 找下一个标签类 token 的起点：`<` 后面跟字母、`/`、`!`、`?`；其余的 `<` 是文字，把紧跟的字符留给下一轮重新判断
    let start = -1;
    let next = '';
    while (start < 0) {
      const c = readByte();
      if (eof) return null;
      if (c !== '<') continue;
      next = readByte();
      if (eof) return null;
      if (isAsciiLetter(next) || next === '/' || next === '!' || next === '?') start = pos - 2;
      else pos--;
    }

    if (next === '!') {
      readMarkupDeclaration();
    } else if (next === '?') {
      pos--;
      readUntilCloseAngle();
    } else if (next === '/') {
      const c = readByte();
      if (eof) return null; // 文本末尾的 `</`
      if (c === '>') continue; // `</>` 不产生 token
      if (!isAsciiLetter(c)) {
        pos--;
        readUntilCloseAngle(); // `</ x>` 之类按注释处理
        continue;
      }
      const tag = readTag(false);
      if (tag === null) return onUnclosed(html.slice(start, pos));
      const hit = onTag(buildToken(start, tag));
      if (hit !== null) return hit;
    } else {
      const tag = readTag(true);
      if (tag === null) return onUnclosed(html.slice(start, pos));
      const rawName = asciiLower(html.slice(tag.name[0], tag.name[1]));
      if (RAW_TEXT_TAGS.has(rawName)) rawTag = rawName; // 自闭合写法（`<style/>`）也一样，Tokenizer 不区分
      const hit = onTag(buildToken(start, tag));
      if (hit !== null) return hit;
    }
  }
}
