import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'dist-portable');
const outputHtmlPath = path.join(rootDir, 'Scrolltide动效实验室-单文件便携版.html');

async function run() {
  // Build as a single classic IIFE script + single CSS file so it works on file:// double-click in any browser
  await build({
    root: rootDir,
    plugins: [react()],
    logLevel: 'info',
    build: {
      outDir,
      emptyOutDir: true,
      cssCodeSplit: false,
      assetsInlineLimit: 100000000,
      rollupOptions: {
        output: {
          format: 'iife',
          inlineDynamicImports: true,
          entryFileNames: 'bundle.js',
          assetFileNames: 'bundle.[ext]',
        },
      },
    },
  });

  const jsPath = path.join(outDir, 'bundle.js');
  const cssPath = path.join(outDir, 'bundle.css');
  const rawHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const jsCode = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
  const cssCode = fs.existsSync(cssPath)
    ? fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style')
    : '';

  // Remove the dev module entry script and inject inline <style> + inline IIFE <script>
  let singleHtml = rawHtml
    .replace(/<script[^>]*type="module"[^>]*src="\/src\/main\.tsx"[^>]*><\/script>/i, '')
    .replace('</head>', `    <style>\n${cssCode}\n    </style>\n  </head>`)
    .replace('</body>', `    <script>\n${jsCode}\n    </script>\n  </body>`);

  fs.writeFileSync(outputHtmlPath, singleHtml, 'utf8');

  // Clean up temporary build folder
  fs.rmSync(outDir, { recursive: true, force: true });

  const stats = fs.statSync(outputHtmlPath);
  const sizeKb = (stats.size / 1024).toFixed(1);
  console.log(`\n✓ Portable single-file HTML ready: ${outputHtmlPath} (${sizeKb} KB)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
