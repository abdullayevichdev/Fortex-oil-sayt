import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * PWA: build tugagach dist/sw.js yaratiladi.
 * Oldindan saqlanadigan fayllar ro'yxati (ilova qobig'i) avtomatik hisoblanadi:
 * index.html + asosiy JS (va uning statik importlari) + CSS + ikonkalar + manifest.
 * Kichik mijoz sahifalari (Taqqoslash, Garaj) ham qo'shiladi. Admin panel, PDF, grafiklar kabi "lazy" bo'laklar birinchi ochilganda keshlanadi.
 */
const pwaPlugin = (): Plugin => ({
  name: 'avtoqon-pwa',
  apply: 'build',
  enforce: 'post',
  writeBundle(options, bundle) {
    const outDir = options.dir || path.resolve(__dirname, 'dist');
    const shell = new Set<string>();
    const visit = (fileName: string) => {
      const chunk = bundle[fileName];
      if (!chunk || shell.has(fileName)) return;
      shell.add(fileName);
      if (chunk.type === 'chunk') {
        chunk.imports.forEach(visit);
        const css = (chunk as unknown as { viteMetadata?: { importedCss?: Set<string> } }).viteMetadata?.importedCss;
        css?.forEach(c => shell.add(c));
      }
    };
    Object.values(bundle).forEach(c => { if (c.type === 'chunk' && c.isEntry) visit(c.fileName); });
    // Mijoz sahifalarining kichik "lazy" bo'laklari (Taqqoslash, Garaj...) ham oflayn ishlashi uchun
    const SMALL = 60 * 1024;
    Object.values(bundle).forEach(c => {
      if (c.type === 'chunk' && c.isDynamicEntry && c.code.length < SMALL && /^(Compare|Garage|Track)/.test(path.basename(c.fileName))) visit(c.fileName);
    });
    Object.values(bundle).forEach(c => { if (c.type === 'asset' && c.fileName.endsWith('.css')) shell.add(c.fileName); });

    const publicFiles = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png']
      .filter(f => fs.existsSync(path.join(outDir, f)));
    const urls = ['/', ...[...shell].sort().map(f => `/${f}`), ...publicFiles.map(f => `/${f}`)];

    const template = fs.readFileSync(path.resolve(__dirname, 'pwa/sw-template.js'), 'utf8');
    const html = fs.existsSync(path.join(outDir, 'index.html')) ? fs.readFileSync(path.join(outDir, 'index.html'), 'utf8') : '';
    const version = crypto.createHash('sha256').update(urls.join('\n')).update(html).update(template).digest('hex').slice(0, 12);

    const sw = template
      .replace("const VERSION = '__VERSION__';", () => `const VERSION = ${JSON.stringify(version)};`)
      .replace('const PRECACHE_URLS = __PRECACHE__;', () => `const PRECACHE_URLS = ${JSON.stringify(urls, null, 2)};`);
    if (/__VERSION__|__PRECACHE__/.test(sw)) throw new Error('pwa: sw-template.js placeholderlari almashtirilmadi');
    fs.writeFileSync(path.join(outDir, 'sw.js'), sw);
    this.info?.(`sw.js: ${urls.length} ta fayl oldindan saqlanadi (versiya ${version})`);
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [react(), pwaPlugin()],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),

      }
    }
  };
});
