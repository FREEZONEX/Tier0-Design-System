import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

// 网站运行时读取仓库里的规范文件（00-foundation、01-tokens、03-brand、DESIGN.md）。
// 开发时直接从仓库根目录提供，构建时复制进 dist。
const repo = path.resolve(__dirname, '..');
const DATA_DIRS = ['00-foundation', '01-tokens', '03-brand', '02-components/guidelines'];
const DATA_FILES = ['DESIGN.md'];
function repoData(): Plugin {
  return {
    name: 'tier0-repo-data',
    transformIndexHtml(html) {
      const script = fs.readFileSync(path.resolve(__dirname, 'public/assets/site.js'));
      const revision = createHash('sha256').update(script).digest('hex').slice(0, 12);
      return html.replace('assets/site.js?v=CONTENT', 'assets/site.js?v=' + revision);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url || '').split('?')[0]);
        const dir = DATA_DIRS.find(d => url.startsWith('/' + d + '/')) || DATA_FILES.find(f => url === '/' + f);
        if (!dir) return next();
        const file = path.join(repo, url);
        if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return next();
        res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/plain; charset=utf-8');
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      for (const d of DATA_DIRS) fs.cpSync(path.join(repo, d), path.resolve(__dirname, 'dist', d), { recursive: true });
      for (const f of DATA_FILES) fs.copyFileSync(path.join(repo, f), path.resolve(__dirname, 'dist', f));
    },
  };
}

export default defineConfig({
  base: './',
  // 独立组件预览由 previews/vite.config.ts 构建，主站不扫描它的入口。
  optimizeDeps: { entries: ['index.html'] },
  plugins: [react(), tailwindcss(), repoData()],
  resolve: { dedupe: ['react', 'react-dom', 'lucide-react', '@radix-ui/react-slot', 'class-variance-authority', 'clsx', 'tailwind-merge'],
    alias: { '@': path.resolve(__dirname, 'src'), '@tier0/ui': path.join(repo, '02-components/packages/ui'), '@tier0/utils': path.join(repo, '02-components/packages/utils/src/shadcn.ts') } },
});
