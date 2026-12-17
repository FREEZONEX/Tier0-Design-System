#!/usr/bin/env node
/**
 * Tier0 品牌规范静态检查脚本（零依赖）
 *
 * 用法：
 *   node scripts/tier0-lint.mjs <file.html|file.css> [...]
 *
 * 检查项（全部来自 01-tokens/color/*.json 与 DESIGN.md）：
 *   1. 非 token 硬编码色值（支持自动从 01-tokens/color 读取合法色板）
 *   2. 禁用视觉效果：玻璃拟态（backdrop-filter: blur）、渐变文字（background-clip: text）、回弹/过冲曲线
 *   3. 禁用英文全大写加宽字距小标签（text-transform: uppercase + letter-spacing >= 0.08em / 1px）
 *   4. 禁用纯文本拼写 Tier0 Logo（应使用 03-brand/logo/assets/ 官方 SVG）
 *   5. 中文页面未声明 IBM Plex Sans SC 字体
 *
 * 退出码：0 = 通过（允许警告），1 = 存在阻断项（error），2 = 用法错误
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function collectHexes(obj, out = new Set()) {
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('$') && k !== '$value') continue;
    if (typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v.trim())) {
      out.add(normalizeHex(v.trim()));
    } else if (typeof v === 'object') {
      collectHexes(v, out);
    }
  }
  return out;
}

function normalizeHex(hex) {
  const h = hex.toLowerCase();
  if (h.length === 4) {
    return '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  }
  return h.slice(0, 7);
}

function loadAllowedColors() {
  const allowed = new Set(['#ffffff', '#000000']);
  for (const rel of [
    '01-tokens/color/base.json',
    '01-tokens/color/light.json',
    '01-tokens/color/dark.json',
  ]) {
    const p = resolve(ROOT, rel);
    if (existsSync(p)) {
      collectHexes(JSON.parse(readFileSync(p, 'utf8')), allowed);
    }
  }
  return allowed;
}

function stripDataUris(text) {
  return text.replace(/data:[a-zA-Z0-9/+.-]+;base64,[A-Za-z0-9+/=]+/g, 'DATA_URI');
}

function stripSvgBlocks(text) {
  return text.replace(/<svg[\s\S]*?<\/svg>/gi, '');
}

function lintFile(filePath, allowedColors) {
  const abs = resolve(filePath);
  if (!existsSync(abs)) {
    return { errors: [`文件不存在：${filePath}`], warnings: [] };
  }

  const raw = stripDataUris(readFileSync(abs, 'utf8'));
  const isHtml = /\.html?$/i.test(abs);
  const errors = [];
  const warnings = [];

  // 提取样式区域（HTML 中的 <style> 或整个 CSS 文件）
  const cssBlocks = isHtml
    ? [...raw.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1])
    : [raw];
  const cssText = cssBlocks.join('\n');

  // 1. 禁用视觉效果：玻璃拟态
  if (/backdrop-filter\s*:\s*[^;]*blur\s*\(/i.test(cssText)) {
    errors.push('检测到玻璃拟态（backdrop-filter: blur），违反 DESIGN.md「Don\'t」规则。');
  }

  // 2. 禁用渐变文字
  if (/(?:-webkit-)?background-clip\s*:\s*text/i.test(cssText)) {
    errors.push('检测到渐变文字（background-clip: text），违反 DESIGN.md「Don\'t」规则。');
  }

  // 3. 禁用回弹/弹性/过冲 cubic-bezier（y1 或 y2 超出 [0, 1]）
  for (const m of cssText.matchAll(/cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/gi)) {
    const y1 = Number(m[2]);
    const y2 = Number(m[4]);
    if (y1 < 0 || y1 > 1 || y2 < 0 || y2 > 1) {
      errors.push(`检测到回弹/过冲缓动曲线 ${m[0]}，违反「不用回弹、弹性、过冲」规则。`);
    }
  }

  // 4. 禁用英文全大写加宽字距小标签
  for (const rule of cssText.matchAll(/[^{}]*\{[^{}]*\}/g)) {
    const block = rule[0];
    if (/text-transform\s*:\s*uppercase/i.test(block)) {
      const ls = block.match(/letter-spacing\s*:\s*([0-9.]+)(em|px)/i);
      if (ls && ((ls[2].toLowerCase() === 'em' && Number(ls[1]) >= 0.08) || (ls[2].toLowerCase() === 'px' && Number(ls[1]) >= 1))) {
        warnings.push(`检测到全大写 + 加宽字距样式（letter-spacing: ${ls[1]}${ls[2]}），注意 DESIGN.md 禁止英文全大写加宽字距的小标签和眉题。`);
      }
    }
  }

  // 5. 检查非 token 色值（排除 SVG 内部路径与注释）
  const cssNoComments = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const unknownColors = new Set();
  for (const m of cssNoComments.matchAll(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g)) {
    const norm = normalizeHex(m[0]);
    if (!allowedColors.has(norm)) {
      unknownColors.add(norm);
    }
  }
  if (unknownColors.size > 0) {
    const list = [...unknownColors].slice(0, 12).join(', ');
    const more = unknownColors.size > 12 ? ` 等共 ${unknownColors.size} 个` : '';
    warnings.push(`发现未在 01-tokens/color/*.json 中定义的色值：${list}${more}。请核对是否应改用 DESIGN.md 语义 token。`);
  }

  // 6. 检查 HTML 中是否用纯文本拼写 Tier0 Logo（仅检查常见标志容器标签）
  if (isHtml) {
    const bodyOnly = stripSvgBlocks(
      raw.replace(/<head[\s\S]*?<\/head>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '')
    );
    const textLogoMatches = [...bodyOnly.matchAll(/<(a|span|div|b|strong|h1)[^>]*class="[^"]*(?:logo|brand)[^"]*"[^>]*>\s*tier\s*0\s*<\/\1>/gi)];
    if (textLogoMatches.length > 0) {
      errors.push('检测到用纯文本拼写 Tier0 Logo，请改用 03-brand/logo/assets/ 中的官方 SVG 文件。');
    }

    // 7. 中文页面字体检查
    const hasChinese = /[\u4e00-\u9fff]/.test(bodyOnly);
    if (hasChinese && !/IBM Plex Sans SC/i.test(raw)) {
      warnings.push('页面包含中文内容，但未检测到 IBM Plex Sans SC 字体声明。');
    }
  }

  return { errors, warnings };
}

const files = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const strict = process.argv.includes('--strict');

if (files.length === 0) {
  console.error('用法：node scripts/tier0-lint.mjs [--strict] <file.html|file.css> [...]');
  process.exit(2);
}

const allowedColors = loadAllowedColors();
let totalErrors = 0;
let totalWarnings = 0;

for (const f of files) {
  const { errors, warnings } = lintFile(f, allowedColors);
  totalErrors += errors.length;
  totalWarnings += warnings.length;
  const label = relative(ROOT, resolve(f)) || f;
  if (errors.length === 0 && warnings.length === 0) {
    console.log(`✓ ${label}：通过 Tier0 品牌静态检查`);
  } else {
    console.log(`\n${label}`);
    for (const e of errors) console.log(`  [错误] ${e}`);
    for (const w of warnings) console.log(`  [提示] ${w}`);
  }
}

if (totalErrors > 0 || (strict && totalWarnings > 0)) {
  process.exit(1);
}
process.exit(0);
