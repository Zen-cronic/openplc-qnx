import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, createReadStream } from 'node:fs';
import { resolve } from 'node:path';

// The plant is built as one ES module, site/plant/plant.js, which the landing page loads after first paint.
// three is not bundled: the built module imports the copy the site already ships (site/vendor/three/, r187),
// so the plant and the 3D belt drawings load three once. The dev server uses the same version from node_modules.
const VENDORED_THREE = '../vendor/three/three.module.js';

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    {
      // The preview page reads the site's own files: /recordings/ is site/floor/recordings/, /fonts/ is site/fonts/r2/
      name: 'site-files',
      configureServer(server) {
        const roots = { recordings: '../site/floor/recordings', fonts: '../site/fonts/r2' };
        const types = { json: 'application/json', woff: 'font/woff', woff2: 'font/woff2' };
        server.middlewares.use((req, res, next) => {
          const m = /^\/(recordings|fonts)\/([\w/.-]+\.(json|woff2?))$/.exec(req.url.split('?')[0]);
          if (!m || m[2].includes('..')) return next();
          const file = resolve(roots[m[1]], m[2]);
          if (!existsSync(file)) return next();
          res.setHeader('Content-Type', types[m[3]]);
          createReadStream(file).pipe(res);
        });
      },
    },
    command === 'build' && {
      name: 'site-three',
      enforce: 'pre',
      resolveId(id) { if (id === 'three') return { id: VENDORED_THREE, external: true }; },
    },
  ],
  publicDir: false,
  server: { host: '127.0.0.1', port: 5402, strictPort: true },
  preview: { host: '127.0.0.1', port: 5402, strictPort: true },
  define: command === 'build' ? { 'process.env.NODE_ENV': JSON.stringify('production') } : {},
  build: {
    outDir: '../site/plant',
    emptyOutDir: true,
    copyPublicDir: false,
    target: 'es2022',
    sourcemap: false,
    minify: 'oxc',
    // Lib mode keeps whitespace by default. The page loads this file as is, so print it compact as well.
    rolldownOptions: { output: { minify: true } },
    lib: { entry: 'src/mount.jsx', formats: ['es'], fileName: () => 'plant.js' },
  },
}));
