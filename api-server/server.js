'use strict';

const http = require('node:http');
const { URL } = require('node:url');

const PORT = Number(process.env.PORT || 10000);
const API_KEY = process.env.TWELVE_DATA_API_KEY || '';
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || 'https://chromechart.vercel.app,https://chromechart.onrender.com,http://localhost:3000,http://127.0.0.1:5500')
    .split(',').map(v => v.trim()).filter(Boolean)
);
const cache = new Map();
const requestCounts = new Map();
const INTERVALS = new Set(['1min','5min','15min','30min','45min','1h','2h','4h','8h','1day','1week','1month']);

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
  return typeof value === 'string' && /^[A-Za-z0-9._:/-]{1,48}$/.test(value);
}
function rateLimit(ip) {
  const now = Date.now();
  const row = requestCounts.get(ip);
  if (!row || now - row.start > 60000) {
    requestCounts.set(ip, { start: now, count: 1 });
    return true;
  }
  row.count += 1;
  return row.count <= 90;
}
async function provider(path, params, ttl = 15000) {
  const url = new URL('https://api.twelvedata.com' + path);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  const cacheKey = url.pathname + '?' + [...url.searchParams.entries()].sort().map(([k,v]) => k+'='+v).join('&');
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.value;
  const response = await fetch(url, {
    headers: { Authorization: 'apikey ' + API_KEY, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.status === 'error' || data.code) {
    const error = new Error(data.message || ('Market-data provider returned HTTP ' + response.status));
    error.status = response.status === 429 ? 429 : (response.status >= 500 ? 502 : 400);
    throw error;
  }
  cache.set(cacheKey, { value: data, expires: Date.now() + ttl });
  if (cache.size > 500) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return data;
}
function errorResponse(err) {
  const message = String(err && err.message || 'Unknown provider error');
  if (/api key|unauthor|invalid.*key/i.test(message)) return { status: 502, body: { error: 'The market-data API key was rejected. Check the Render environment variable.' } };
  if (/credit|limit|quota|too many/i.test(message)) return { status: 429, body: { error: 'The Twelve Data request quota has been reached. Wait for the quota window to reset.' } };
  return { status: err.status || 502, body: { error: message.slice(0, 240) } };
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return send(res, 403, { error: 'Origin not allowed.' }, 'null');
  }
  const corsOrigin = origin || 'null';
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    });
    return res.end();
  }
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
  if (!rateLimit(ip)) return send(res, 429, { error: 'Too many requests. Please slow down.' }, corsOrigin);

  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' }, corsOrigin);
  if (url.pathname === '/api/health') {
    return send(res, 200, {
      status: 'ok',
      provider: 'Twelve Data',
      apiKeyConfigured: Boolean(API_KEY),
      timestamp: new Date().toISOString()
    }, corsOrigin);
  }
  if (!url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Not found.' }, corsOrigin);
  if (!API_KEY) return send(res, 503, { error: 'Market-data backend is not configured. Add TWELVE_DATA_API_KEY to this Render web service.' }, corsOrigin);

  try {
    let data;
    if (url.pathname === '/api/search') {
      const query = (url.searchParams.get('q') || '').trim();
      if (query.length < 2 || query.length > 60) return send(res, 400, { error: 'Search query must contain 2–60 characters.' }, corsOrigin);
      data = await provider('/symbol_search', { symbol: query, outputsize: 30 }, 6 * 60 * 60 * 1000);
    } else if (url.pathname === '/api/catalog') {
      const type = url.searchParams.get('type');
      if (!['stocks','etfs'].includes(type)) return send(res, 400, { error: 'Catalog type must be stocks or etfs.' }, corsOrigin);
      const symbol = (url.searchParams.get('symbol') || '').trim();
      const country = (url.searchParams.get('country') || '').trim();
      const exchange = (url.searchParams.get('exchange') || '').trim();
      if (!symbol && !country && !exchange) return send(res, 400, { error: 'Use a symbol, country, or exchange filter to keep catalog requests bounded.' }, corsOrigin);
      data = await provider('/' + type, { symbol, country, exchange }, 6 * 60 * 60 * 1000);
    } else if (url.pathname === '/api/quote') {
      const symbol = url.searchParams.get('symbol') || '';
      const exchange = url.searchParams.get('exchange') || '';
      if (!validSymbol(symbol)) return send(res, 400, { error: 'Invalid symbol.' }, corsOrigin);
      data = await provider('/quote', { symbol, exchange }, 15000);
    } else if (url.pathname === '/api/quotes') {
      const symbols = (url.searchParams.get('symbols') || '').split(',').map(s => s.trim()).filter(Boolean);
      if (!symbols.length || symbols.length > 10 || symbols.some(s => !validSymbol(s))) {
        return send(res, 400, { error: 'Provide 1–10 valid comma-separated symbols.' }, corsOrigin);
      }
      data = await provider('/quote', { symbol: symbols.join(',') }, 15000);
    } else if (url.pathname === '/api/series') {
      const symbol = url.searchParams.get('symbol') || '';
      const exchange = url.searchParams.get('exchange') || '';
      const interval = url.searchParams.get('interval') || '1day';
      const outputsize = Math.min(500, Math.max(50, Number(url.searchParams.get('outputsize') || 300)));
      if (!validSymbol(symbol)) return send(res, 400, { error: 'Invalid symbol.' }, corsOrigin);
      if (!INTERVALS.has(interval)) return send(res, 400, { error: 'Unsupported chart interval.' }, corsOrigin);
      data = await provider('/time_series', { symbol, exchange, interval, outputsize, timezone: 'UTC', order: 'ASC' }, 60000);
    } else if (url.pathname === '/api/usage') {
      data = await provider('/api_usage', {}, 30000);
    } else {
      return send(res, 404, { error: 'Unknown API route.' }, corsOrigin);
    }
    return send(res, 200, data, corsOrigin);
  } catch (err) {
    const mapped = errorResponse(err);
    return send(res, mapped.status, mapped.body, corsOrigin);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('ChromeChart API listening on port ' + PORT);
});
