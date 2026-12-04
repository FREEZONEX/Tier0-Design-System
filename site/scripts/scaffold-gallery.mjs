// 从 Tier0-App-Scaffold 构建组件门户：
//  1) public/scaffold-v<commit>/ 多文件版本（本地预览与部署用）
//  2) public/scaffold-v<commit>/single.html 可选单文件版本（--single）（打包成单个 HTML 时嵌入；预览 iframe 改为 srcdoc）
// 版本化输出随网站提交。SCAFFOLD_DIR 指向干净的脚手架仓库，默认是相邻目录。
import { execSync, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, cpSync } from 'node:fs';
import { resolve, join } from 'node:path';

const site = resolve(import.meta.dirname, '..');
const repo = resolve(process.env.SCAFFOLD_DIR || join(site, '../../Tier0-App-Scaffold'));
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
const branch = execFileSync('git', ['branch', '--show-current'], { cwd: repo, encoding: 'utf8' }).trim();
if (execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: repo, encoding: 'utf8' }).trim()) {
  throw new Error('脚手架存在已跟踪文件的本地改动，请先确认来源后再同步。');
}
const folder = `scaffold-v${commit.slice(0, 7)}`;
const out = join(site, 'public', folder);
const work = join(repo, '.output', 'ds-gallery');
const run = cmd => execSync(cmd, { cwd: repo, stdio: 'inherit' });

// 先构建上游门户原生入口，成功后才替换预览，保留源码提交以便复核。
execFileSync('npm', ['run', 'gallery:build', '--', '--base', './'], { cwd: repo, stdio: 'inherit' });
rmSync(out, { recursive: true, force: true });
cpSync(join(repo, '.output/component-gallery'), out, { recursive: true });
writeFileSync(join(out, 'source.json'), JSON.stringify({ repository: 'FREEZONEX/Tier0-App-Scaffold', branch, commit }, null, 2) + '\n');
// 上游应用图标使用站点根路径；嵌入子目录时只转换这些静态资源引用。
for (const file of readdirSync(join(out, 'assets')).filter(name => name.endsWith('.js'))) {
  const path = join(out, 'assets', file);
  let body = readFileSync(path, 'utf8');
  for (const asset of ['app-icon.png', 'app-icon.svg', 'builder-logo-dark.svg', 'tier0-logo.svg']) {
    for (const quote of ['"', "'", '`']) body = body.replaceAll(`${quote}/${asset}${quote}`, `${quote}./${asset}${quote}`);
  }
  writeFileSync(path, body);
}
const portal = join(site, 'public/assets/site.js');
writeFileSync(portal, readFileSync(portal, 'utf8').replace(/scaffold-v[0-9a-f]+\/(index|single)\.html/g, (_, entry) => `${folder}/${entry}.html`));
console.log('脚手架门户已同步：', folder, commit);
// 单文件导出仅在显式请求时构建，普通网站始终使用上游多文件门户。
if (!process.argv.includes('--single')) process.exit(0);

// 2) 单文件：index 与 preview 各自内联
const single = entry => {
  const dir = join(work, entry);
  const cfg = join(repo, '.output', `ds-${entry}.config.mjs`);
  writeFileSync(cfg, `import {defineConfig} from 'vite';import react from '@vitejs/plugin-react';import tailwind from '@tailwindcss/vite';
const root=${JSON.stringify(join(repo, 'gallery') + '/')};
export default defineConfig({root,base:'./',publicDir:false,plugins:[react(),tailwind()],resolve:{alias:{'@':${JSON.stringify(join(repo, 'src'))}}},
build:{emptyOutDir:true,outDir:${JSON.stringify(dir)},assetsInlineLimit:1e9,cssCodeSplit:false,rollupOptions:{input:root+'${entry}.html',output:{inlineDynamicImports:true}}}});`);
  run(`npx vite build --config ${JSON.stringify(cfg)} --logLevel error`);
  rmSync(cfg, { force: true });
  const a = join(dir, 'assets');
  const file = ext => join(a, readdirSync(a).find(f => f.endsWith(ext)));
  return readFileSync(join(dir, entry + '.html'), 'utf8')
    .replace(/<script type="module" crossorigin src="[^"]+"><\/script>/, () => `<script type="module">${readFileSync(file('.js'), 'utf8').replaceAll('</script', '<\\/script')}</script>`)
    .replace(/<link rel="stylesheet" crossorigin href="\.\/assets\/([^"]+)">/g, (m, f) => `<style>${readFileSync(join(a, f), 'utf8')}</style>`);
};
const index = single('index');
const preview = single('preview');
// iframe 指向 preview.html?xxx 时改为 srcdoc，并让预览页读到原来的查询参数
const shim = `<script>(function(){var P=${JSON.stringify(preview).replaceAll('</script', '<\\/script')};
function to(f,v){var q=String(v).split('?')[1]||'';f.srcdoc=P.replace('<head>',function(){return '<head><script>(function(){var Q='+JSON.stringify('?'+q)+',U=URLSearchParams;window.URLSearchParams=class extends U{constructor(x){super(x===undefined||x===location.search?Q:x)}}})()<\\/script>'});}
var d=Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype,'src');
Object.defineProperty(HTMLIFrameElement.prototype,'src',{get:d.get,set:function(v){if(/^(\\.\\/)?preview\\.html/.test(String(v)))to(this,v);else d.set.call(this,v);},configurable:true});
var sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(this.tagName==='IFRAME'&&n==='src'&&/^(\\.\\/)?preview\\.html/.test(String(v)))return to(this,v);return sa.call(this,n,v);};})();</script>`;
writeFileSync(join(out, 'single.html'), index.replace('<head>', () => '<head>' + shim));
rmSync(work, { recursive: true, force: true });
console.log('scaffold gallery →', out);
