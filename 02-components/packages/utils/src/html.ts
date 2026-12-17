/**
 * 从 HTML 字符串中提取纯文本内容
 *
 * 用 DOMParser 解析：产出的是惰性文档（不加载资源、不执行脚本），
 * 不能再用 `div.innerHTML = html`——那会在活文档里解析，`<img src=x onerror=...>` 会真的触发。
 */
export function extractTextFromHtml(html: string | undefined | null): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body?.textContent ?? '';
}
