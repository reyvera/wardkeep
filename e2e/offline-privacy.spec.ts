import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import ts from 'typescript';

// Exercise the shipped client and worker on an isolated origin, including
// Cache Storage, service-worker activation and the browser's offline mode.
test('switching accounts discards legacy writes and cannot surface cached records', async ({
  page,
  context,
}) => {
  const writes: string[] = [];
  const server = createServer((req, res) => {
    if (req.url === '/sw.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end(readFileSync('apps/web/public/sw.js'));
    } else if (req.url === '/api/accounts') {
      if (req.method !== 'GET') writes.push(String(req.headers.authorization));
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ owner: req.headers.authorization }));
    } else if (req.url === '/api-client.js' || req.url === '/register-sw.js') {
      const path = req.url === '/api-client.js'
        ? 'apps/web/src/lib/api-client.ts'
        : 'apps/web/src/lib/register-sw.ts';
      res.setHeader('Content-Type', 'application/javascript');
      res.end(
        ts.transpileModule(readFileSync(path, 'utf8'), {
          compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
        }).outputText,
      );
    } else {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><title>Shared browser</title>');
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(0, '127.0.0.1', resolve);
  });
  try {
    await page.goto('http://127.0.0.1:' + (server.address() as AddressInfo).port);
    await page.evaluate(async () => {
      localStorage.setItem(
        'offline-queue',
        JSON.stringify([{ method: 'POST', path: '/accounts', body: { name: 'A only' } }]),
      );
      const legacy = await caches.open('budgetapp-v1');
      await legacy.put('/api/accounts', new Response('Private A'));
      const register = '/register-sw.js';
      (await import(register)).registerServiceWorker();
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    expect(await page.evaluate(() => caches.keys())).not.toContain('budgetapp-v1');
    expect(await page.evaluate(() => localStorage.getItem('offline-queue'))).toBeNull();

    const clientModule = '/api-client.js';
    expect(
      await page.evaluate(async (module) => {
        const { apiClient } = await import(module);
        apiClient.setToken('A');
        return apiClient.get('/accounts');
      }, clientModule),
    ).toEqual({ owner: 'Bearer A' });

    await context.setOffline(true);
    const results = await page.evaluate(async (module) => {
      const { apiClient } = await import(module);
      const outcomes = await Promise.allSettled([
        apiClient.post('/accounts', { name: 'Private A' }),
        apiClient.post('/auth/login', { password: 'test-only' }),
      ]);
      apiClient.setToken(null);
      apiClient.setToken('B');
      outcomes.push(...(await Promise.allSettled([apiClient.get('/accounts')])));
      return outcomes.map((result) => result.status);
    }, clientModule);
    expect(results).toEqual(['rejected', 'rejected', 'rejected']);
    expect(await page.evaluate(() => localStorage.getItem('offline-queue'))).toBeNull();
    expect(await page.evaluate(async () => !!(await caches.match('/api/accounts')))).toBe(false);
    await context.setOffline(false);
    expect(
      await page.evaluate(async (module) => {
        const { apiClient } = await import(module);
        return apiClient.get('/accounts');
      }, clientModule),
    ).toEqual({ owner: 'Bearer B' });
    expect(writes).toEqual([]);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
