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
      ALLOWED_ORIGINS: 'http://localhost:3000',
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      MARKET_DATA_PROVIDER: '',
      MARKET_DATA_LICENSE_CONFIRMED: '',
      ALLOW_UNOFFICIAL_MARKET_DATA: ''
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

test('health reports the global terminal and a gated price feed', async () => {
  const response = await fetch(base + '/api/health');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.product, 'ChromeChart Global Market Terminal');
  assert.equal(body.priceFeedReady, false);
});

test('market status never claims production readiness without a provider', async () => {
  const response = await fetch(base + '/api/market/status');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.priceFeedReady, false);
  assert.equal(body.licensedDisplayConfirmed, false);
});

test('global exchange and catalogue routes fail closed without database configuration', async () => {
  for (const route of [
    '/api/exchanges',
    '/api/catalog/status',
    '/api/indices?exchange=XNAS',
    '/api/instruments?exchange=XNAS&type=EQUITY'
  ]) {
    const response = await fetch(base + route);
    const body = await response.json();
    assert.equal(response.status, 200, route);
    assert.equal(body.configured, false, route);
    assert.deepEqual(body.results || [], [], route);
  }
});

test('global symbol search uses the authorized catalogue, not a public scraping fallback', async () => {
  const response = await fetch(base + '/api/search?q=Apple');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.configured, false);
  assert.deepEqual(body.quotes, []);
});

test('invalid exchange MICs are rejected', async () => {
  const response = await fetch(base + '/api/instruments?exchange=NSE&type=EQUITY');
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.match(body.error, /four-character MIC/);
});

test('global price history is disabled until a licensed provider is integrated', async () => {
  const response = await fetch(base + '/api/series?symbol=AAPL&market=global&interval=1d');
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.match(body.error, /Licensed global market-data provider/);
});

test('global catalogue imports require the private bearer token', async () => {
  for (const route of ['/api/admin/global-instruments/import', '/api/admin/global-indices/import']) {
    const response = await fetch(base + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instruments: [], indices: [] })
    });
    assert.equal(response.status, 401, route);
  }
});

test('unknown routes return a structured 404', async () => {
  const response = await fetch(base + '/api/not-a-route');
  const body = await response.json();
  assert.equal(response.status, 404);
  assert.equal(body.error, 'Unknown API route.');
});
