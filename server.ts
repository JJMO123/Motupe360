import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { ViteDevServer } from 'vite';
import { buildDynamicAssetLinksJson } from './api/assetlinks.js';
import { renderSharePageHtml } from './api/_shareService.js';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  let viteDevServer: ViteDevServer | null = null;
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    viteDevServer = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
  }

  app.get('/.well-known/assetlinks.json', async (_req, res) => {
    try {
      const json = await buildDynamicAssetLinksJson();
      res.status(200).type('application/json').send(json);
    } catch {
      res.status(500).json([]);
    }
  });

  app.get('/share/:type/:id', async (req, res, next) => {
    const rawType = req.params.type;
    if (rawType !== 'place' && rawType !== 'community' && rawType !== 'business') {
      next();
      return;
    }

    try {
      const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
      const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
      const origin = `${proto === 'https' ? 'https' : 'http'}://${host}`;

      let baseHtml: string | undefined;
      if (viteDevServer) {
        const indexHtmlPath = path.resolve(process.cwd(), 'index.html');
        if (fs.existsSync(indexHtmlPath)) {
          const rawTemplate = fs.readFileSync(indexHtmlPath, 'utf8');
          baseHtml = await viteDevServer.transformIndexHtml(req.originalUrl, rawTemplate);
        }
      }

      const html = await renderSharePageHtml({
        type: rawType,
        id: req.params.id || '',
        origin,
        baseHtml,
      });
      res.status(200).type('text/html').send(html);
    } catch (error) {
      console.error('Error rendering /share page:', error);
      next(error);
    }
  });

  if (viteDevServer) {
    app.use(viteDevServer.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Perú en 360° server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
