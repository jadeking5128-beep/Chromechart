'use strict';

const http = require('node:http');
const { URL } = require('node:url');
const kraken = require('./providers/kraken');

const PORT = Number(process.env.PORT || 10000);
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || 'https://chromechart.vercel.app,http://localhost:3000,http://127.0.0.1:5500')
    .split(',').map(value => value.trim()).filter(Boolean)
);
const requestCounts = new Map();

function send(res, status, payload, origin) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origin || 'null',
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(payload));
}

function validSymbol(value) {
  return typeof value === 'string' && /^[A-Za-z0-9.^_=&/-]{1,48}$/.test(value);
}

function rateLimit(ip) {
  const now = Date.now();
  const row = requestCounts.get(ip);
  if (!row || now - row.start > 60000) {
    requestCounts.set(ip, { start: now, count: 1 });
    return true;
  }
  row.count += 1;
  return row.count <= 100;
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (origin && !ALLOWED_ORIGINS.has(origin)) return send(res, 403, { error: 'Origin not allowed.' }, 'null');
  const corsOrigin = origin || 'null';
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin'
    });
    return res.end();
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' }, corsOrigin);
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
  if (!rateLimit(ip)) return send(res, 429, { error: 'Request limit reached. Wait a moment and retry.' }, corsOrigin);

  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/health') {
      return send(res, 200, {
        status: 'ok',
        product: 'ChromeChart Public Data Mode',
        providers: { crypto: 'Kraken public spot REST' },
        authenticationRequired: false,
        subscriptionsRequired: false,
        equityMode: 'hosted_chart_widget_only',
        timestamp: new Date().toISOString()
      }, corsOrigin);
    }

    if (url.pathname === '/api/market/status') {
      return send(res, 200, {
        status: 'public_data_mode',
        authenticationRequired: false,
        subscriptionsRequired: false,
        crypto: {
          available: true,
          source: 'Kraken public spot REST',
          authenticationRequired: false,
          intervals: Object.keys(kraken.INTERVALS)
        },
        equities: {
          available: false,
          mode: 'hosted_widget_display_only',
          scannerAvailable: false,
          note: 'Equity charts use the hosted TradingView widget. No programmatic equity feed, API key or subscription is configured.'
        },
        scanner: {
          available: true,
          market: 'Kraken USD spot pairs only',
          note: 'Technical classifications are calculated from returned historical candles and are not predictions.'
        }
      }, corsOrigin);
    }

    if (url.pathname === '/api/catalog/status') {
      return send(res, 200, {
        configured: false,
        catalogueAvailable: false,
        status: 'not_configured',
        source: 'No external catalogue service is connected; Kraken public pairs are discovered directly.'
      }, corsOrigin);
    }

    if (url.pathname === '/api/crypto/pairs') {
      const q = (url.searchParams.get('q') || '').trim();
      const limit = Math.min(250, Math.max(1, Number(url.searchParams.get('limit') || 250)));
      const rows = q ? await kraken.searchPairs(q, limit) : (await kraken.getPairs()).slice(0, limit);
      return send(res, 200, {
        results: rows,
        count: rows.length,
        source: 'Kraken public AssetPairs endpoint',
        receivedAt: new Date().toISOString()
      }, corsOrigin);
    }

    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim();
      const market = (url.searchParams.get('market') || 'global').toLowerCase();
      if (q.length < 2 || q.length > 60) return send(res, 400, { error: 'Search query must contain 2–60 characters.' }, corsOrigin);
      if (market !== 'crypto') {
        return send(res, 200, {
          quotes: [],
          configured: false,
          source: 'No-key mode',
          note: 'Use the hosted chart symbol search for equities. Programmatic equity search and scanning are not available without a permitted data feed.'
        }, corsOrigin);
      }
      const rows = await kraken.searchPairs(q, 25);
      return send(res, 200, { quotes: rows, configured: true, source: 'Kraken public AssetPairs endpoint' }, corsOrigin);
    }

    if (url.pathname === '/api/series') {
      const symbol = (url.searchParams.get('symbol') || '').trim();
      const market = (url.searchParams.get('market') || 'global').toLowerCase();
      const interval = url.searchParams.get('interval') || '1d';
      const outputsize = Math.min(500, Math.max(50, Number(url.searchParams.get('outputsize') || 300)));
      if (!validSymbol(symbol)) return send(res, 400, { error: 'Invalid symbol.' }, corsOrigin);
      if (market !== 'crypto') {
        return send(res, 503, { error: 'Programmatic equity candles are disabled in strict no-key mode. Use the hosted chart for display only.' }, corsOrigin);
      }
      const data = await kraken.getSeries(symbol, interval, outputsize);
      return send(res, 200, data, corsOrigin);
    }

    if (url.pathname === '/api/quote') {
      const symbol = (url.searchParams.get('symbol') || '').trim();
      const market = (url.searchParams.get('market') || 'global').toLowerCase();
      if (!validSymbol(symbol)) return send(res, 400, { error: 'Invalid symbol.' }, corsOrigin);
      if (market !== 'crypto') return send(res, 503, { error: 'Programmatic equity quotes are disabled in strict no-key mode.' }, corsOrigin);
      const data = await kraken.getQuote(symbol);
      return send(res, 200, data, corsOrigin);
    }

    if (url.pathname === '/api/quotes') {
      const symbols = (url.searchParams.get('symbols') || '').split(',').map(value => value.trim()).filter(Boolean);
      const market = (url.searchParams.get('market') || 'global').toLowerCase();
      if (!symbols.length || symbols.length > 10 || symbols.some(value => !validSymbol(value))) {
        return send(res, 400, { error: 'Provide 1–10 valid comma-separated symbols.' }, corsOrigin);
      }
      if (market !== 'crypto') return send(res, 503, { error: 'Programmatic equity quotes are disabled in strict no-key mode.' }, corsOrigin);
      const data = await Promise.all(symbols.map(async symbol => {
        try { return await kraken.getQuote(symbol); }
        catch (error) { return { symbol, error: String(error.message || error).slice(0, 180) }; }
      }));
      return send(res, 200, data, corsOrigin);
    }

    return send(res, 404, { error: 'Unknown API route.' }, corsOrigin);
  } catch (error) {
    return send(res, error.status || 502, { error: String(error.message || 'Public data source error').slice(0, 220) }, corsOrigin);
  }
});

server.listen(PORT, '0.0.0.0', () => console.log('ChromeChart no-key public data API listening on port ' + PORT));
