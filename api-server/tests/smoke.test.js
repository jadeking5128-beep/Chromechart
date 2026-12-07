'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const port = 18443;
const base = 'http://127.0.0.1:' + port;
let server;

test.before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: {
      ...process.env,
      PORT: String(port),
      ALLOWED_ORIGINS: 'http://localhost:3000'
    },
    stdio: 'ignore'
  });
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(base + '/api/health');
      if (response.ok) return;
    } catch (_) {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('API server did not become ready.');
});

test.after(() => {
  if (server && !server.killed) server.kill('SIGTERM');
});

test('health reports strict no-key public data mode', async () => {
  const response = await fetch(base + '/api/health');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.product, 'ChromeChart Public Data Mode');
  assert.equal(body.authenticationRequired, false);
  assert.equal(body.subscriptionsRequired, false);
  assert.equal(body.equityMode, 'hosted_chart_widget_only');
});

test('market status exposes crypto and keeps equities display-only', async () => {
  const response = await fetch(base + '/api/market/status');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, 'public_data_mode');
  assert.equal(body.crypto.available, true);
  assert.equal(body.crypto.authenticationRequired, false);
  assert.equal(body.equities.available, false);
  assert.equal(body.equities.scannerAvailable, false);
});

test('catalogue status confirms that no external database is required', async () => {
  const response = await fetch(base + '/api/catalog/status');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.configured, false);
  assert.equal(body.catalogueAvailable, false);
});

test('global symbol search returns no programmatic equity feed', async () => {
  const response = await fetch(base + '/api/search?q=Apple&market=global');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.configured, false);
  assert.deepEqual(body.quotes, []);
  assert.match(body.note, /hosted chart symbol search/);
});

test('equity candles are explicitly unavailable in no-key mode', async () => {
  const response = await fetch(base + '/api/series?symbol=AAPL&market=global&interval=1d');
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.match(body.error, /strict no-key mode/);
});

test('equity quote endpoints are explicitly unavailable in no-key mode', async () => {
  const response = await fetch(base + '/api/quote?symbol=AAPL&market=global');
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.match(body.error, /strict no-key mode/);
});

test('unsupported HTTP methods are rejected', async () => {
  const response = await fetch(base + '/api/health', { method: 'POST' });
  assert.equal(response.status, 405);
});

test('unknown routes return a structured 404', async () => {
  const response = await fetch(base + '/api/not-a-route');
  const body = await response.json();
  assert.equal(response.status, 404);
  assert.equal(body.error, 'Unknown API route.');
});

test('CORS rejects unapproved frontend origins', async () => {
  const response = await fetch(base + '/api/health', { headers: { Origin: 'https://not-approved.example' } });
  assert.equal(response.status, 403);
});
