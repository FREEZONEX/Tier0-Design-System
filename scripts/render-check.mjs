#!/usr/bin/env node
/**
 * Tier0 HTML 物料本地无头渲染脚本（零第三方依赖，调用本机 Chrome / Chromium）
 *
 * 用法：
 *   node scripts/render-check.mjs <input.html> --out <dir> [--name <stem>] --size 1200x1200 [--size 1080x1440 ...]
 *
 * 输出：
 *   <dir>/<stem>-<W>x<H>.png，并在 stdout 打印一行 JSON 供 AI / 脚本读取验收。
 * 退出码：0 = 成功，2 = 参数错误或未找到本机 Chrome/Chromium。
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'google-chrome',
  'chromium',
  'chromium-browser',
].filter(Boolean);

function findChrome() {
  for (const bin of CHROME_CANDIDATES) {
    if (bin.startsWith('/')) {
      if (existsSync(bin)) return bin;
    } else {
      try {
        execFileSync('which', [bin], { stdio: 'ignore' });
        return bin;
      } catch {}
    }
  }
  return null;
}

const args = process.argv.slice(2);
let htmlPath = '';
let outDir = '';
let stem = '';
const sizes = [];
let budget = 2000;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--out') outDir = args[++i] || '';
  else if (a === '--name') stem = args[++i] || '';
  else if (a === '--size') sizes.push(args[++i] || '');
  else if (a === '--wait') budget = Number(args[++i]) || 2000;
  else if (!a.startsWith('-') && !htmlPath) htmlPath = a;
}

if (!htmlPath || !outDir || sizes.length === 0) {
  console.error('用法：node scripts/render-check.mjs <input.html> --out <dir> [--name <stem>] --size 1200x1200 [--size ...]');
  process.exit(2);
}

const absHtml = resolve(htmlPath);
if (!existsSync(absHtml)) {
  console.error(`找不到输入文件：${absHtml}`);
  process.exit(2);
}

const chrome = findChrome();
if (!chrome) {
  console.error('未找到本机 Chrome / Chromium，请安装 Google Chrome 或设置 CHROME_PATH 环境变量。');
  process.exit(2);
}

const absOut = resolve(outDir);
mkdirSync(absOut, { recursive: true });
const baseName = stem || basename(absHtml, extname(absHtml));
const url = pathToFileURL(absHtml).href;
const outputs = [];

for (const spec of sizes) {
  const m = /^(\d{2,5})x(\d{2,5})$/.exec(spec);
  if (!m) {
    console.error(`无效尺寸：${spec}（示例：1200x1200）`);
    process.exit(2);
  }
  const width = Number(m[1]);
  const height = Number(m[2]);
  const outFile = join(absOut, `${baseName}-${width}x${height}.png`);
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--window-size=${width},${height}`,
      `--virtual-time-budget=${budget}`,
      `--screenshot=${outFile}`,
      url,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );
  outputs.push({ path: outFile, width, height, bytes: statSync(outFile).size });
}

console.log(JSON.stringify({ ok: true, input: absHtml, outputs }));
