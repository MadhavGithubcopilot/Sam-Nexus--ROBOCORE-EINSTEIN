import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'http';
import { createApp } from '../../server';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('SAM NEXUS Express API Security & Routing', () => {
  it('returns service metadata on GET /api/health with security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const body = (await res.json()) as { status: string; service: string; vendor: string };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('SAM NEXUS');
    expect(body.vendor).toBe('ROBOCORE EINSTEIN');
  });

  it('rejects unauthenticated access to all protected AI endpoints with 401', async () => {
    const protectedEndpoints = [
      '/api/assistant/chat',
      '/api/assistant/transcribe',
      '/api/assistant/tts',
      '/api/studio/create-agent',
      '/api/orchestrator/run',
      '/api/builder/generate',
      '/api/builder/inspect',
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(401);
    }
  });

  it('rejects malformed Bearer tokens with 401', async () => {
    const res = await fetch(`${baseUrl}/api/assistant/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.jwt.token',
      },
      body: JSON.stringify({ message: 'hello' }),
    });
    expect(res.status).toBe(401);
  });

  it('returns 404 JSON for unknown /api routes', async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('API route not found.');
  });
});
