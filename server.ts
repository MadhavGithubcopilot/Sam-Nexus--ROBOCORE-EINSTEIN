import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { requireAuth } from './server/authMiddleware.ts';
import { assistantRouter } from './server/routes/assistant.ts';
import { studioRouter } from './server/routes/studio.ts';
import { orchestratorRouter } from './server/routes/orchestrator.ts';
import { builderRouter } from './server/routes/builder.ts';
import { attachLiveBridge } from './server/liveBridge.ts';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'SAM NEXUS',
      vendor: 'ROBOCORE EINSTEIN',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.use('/api/assistant', requireAuth, assistantRouter);
  app.use('/api/studio', requireAuth, studioRouter);
  app.use('/api/orchestrator', requireAuth, orchestratorRouter);
  app.use('/api/builder', requireAuth, builderRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  attachLiveBridge(server);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`SAM NEXUS server running on http://0.0.0.0:${port}`);
  });
}

if (process.env.VITEST !== 'true') {
  startServer().catch((err) => {
    console.error('Failed to start SAM NEXUS server:', err);
    process.exit(1);
  });
}
