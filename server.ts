import path from 'path';
import express from 'express';
import { createApp } from './server/app';
import { assertConfig, config } from './server/config';
import { db } from './server/db';

async function startServer() {
  assertConfig();
  const apiOnly = process.argv.includes('--api-only');
  if (apiOnly && (!config.isProd || config.apiProxySecret.length < 32)) {
    throw new Error('API-only mode requires NODE_ENV=production and API_PROXY_SECRET (at least 32 characters).');
  }
  const app = createApp(apiOnly ? config.apiProxySecret : undefined);

  if (!apiOnly && config.isProd) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get(/\.xlsx$/i, (_req, res) => {
      res.status(404).type('text/plain').send('Template file not found.');
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else if (!apiOnly) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`SIES Teacher Evaluation System listening on http://0.0.0.0:${config.port}`);
    console.log(`AI question generator: ${config.ai.provider}`);
  });

  const shutdown = () => {
    server.close(() => {
      db.end().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
