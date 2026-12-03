import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  analyzeGoogleMapsPlace,
  ApiRequestError,
  verifyAdminBearerToken,
} from './server/analyzePlaceService.ts';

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
      };
      const result = await analyzeGoogleMapsPlace({
        mapsUrl: typeof body.mapsUrl === 'string' ? body.mapsUrl : '',
        imageDataUrl: typeof body.imageDataUrl === 'string' ? body.imageDataUrl : undefined,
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

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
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
