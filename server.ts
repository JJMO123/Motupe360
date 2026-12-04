import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { ViteDevServer } from 'vite';
import {
  analyzeGoogleMapsPlace,
  ApiRequestError,
  verifyAdminBearerToken,
} from './api/_analyzePlaceService.js';
import { renderSharePageHtml } from './api/_shareService.js';
import { synthesizeTourAudio } from './api/_ttsService.js';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/analyze-place', async (req, res) => {
    try {
      await verifyAdminBearerToken(req.headers.authorization);
      const body = (req.body ?? {}) as {
        mapsUrl?: unknown;
        imageDataUrl?: unknown;
        availableCities?: unknown;
      };
      const result = await analyzeGoogleMapsPlace({
        mapsUrl: typeof body.mapsUrl === 'string' ? body.mapsUrl : '',
        imageDataUrl: typeof body.imageDataUrl === 'string' ? body.imageDataUrl : undefined,
        availableCities: Array.isArray(body.availableCities)
          ? (body.availableCities as Array<{ id: string; name: string; department: string }>)
          : undefined,
      });
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      console.error('Error analyzing place with Gemini:', error);
      res.status(500).json({
        error: 'No se pudo analizar el enlace de Google Maps con la IA en este momento.',
      });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        text?: unknown;
        lang?: unknown;
        placeId?: unknown;
      };
      const result = await synthesizeTourAudio({
        text: typeof body.text === 'string' ? body.text : '',
        lang: typeof body.lang === 'string' ? body.lang : 'es',
        placeId: typeof body.placeId === 'string' ? body.placeId : undefined,
      });
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      console.error('Error generating AI audio guide:', error);
      res.status(500).json({
        error: 'No se pudo generar la audioguía en este momento.',
      });
    }
  });

  let viteDevServer: ViteDevServer | null = null;
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    viteDevServer = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
  }

  app.get('/share/:type/:id', async (req, res, next) => {
    const rawType = req.params.type;
    if (rawType !== 'place' && rawType !== 'community') {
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
