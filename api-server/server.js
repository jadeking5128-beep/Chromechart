'use strict';

const http = require('node:http');
const { URL } = require('node:url');
const xignite = require('./providers/xignite');

const PORT = Number(process.env.PORT || 10000);
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || 'https://chromechart.vercel.app,https://chromechart.onrender.com,http://localhost:3000,http://127.0.0.1:5500')
    .split(',').map(v => v.trim()).filter(Boolean)
);
const cache = new Map();
const requestCounts = new Map();
const INTERVALS = new Set(['1m','2m','5m','15m','30m','60m','90m','1h','1d','5d','1wk','1mo','3mo']);
const KRAKEN_INTERVALS = { '1m': 1, '2m': 5, '5m': 5, '15m': 15, '30m': 30, '60m': 60, '90m': 60, '1h': 60, '1d': 1440, '5d': 1440, '1wk': 10080, '1mo': 21600, '3mo': 21600 };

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
  return typeof value === 'string' && /^[A-Za-z0-9.^_=&-]{1,48}$/.test(value);
}
function rateLimit(ip) {
  const now = Date.now();
  const row = requestCounts.get(ip);
  if (!row || now - row.start > 60000) {
    requestCounts.set(ip, { start: now, count: 1 });
    return true;
  }
  row.count += 1;
  return row.count <= 120;
}
async function cached(key, ttl, fn) {
  const row = cache.get(key);
  if (row && row.expires > Date.now()) return row.value;
  const value = await fn();
  cache.set(key, { value, expires: Date.now() + ttl });
  if (cache.size > 700) cache.delete(cache.keys().next().value);
  return value;
}
async function jsonFetch(url, headers = {}) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 ChromeChart/1.0', 'Accept': 'application/json', ...headers },
    signal: AbortSignal.timeout(12000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.chart?.error?.description || data?.message || ('Data source HTTP ' + response.status));
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  return data;
}
function yahooInterval(interval) {
  const map = { '1m':'1m','2m':'2m','5m':'5m','15m':'15m','30m':'30m','60m':'60m','90m':'90m','1h':'60m','1d':'1d','5d':'1d','1wk':'1wk','1mo':'1mo','3mo':'3mo' };
  return map[interval] || '5m';
}
function rangeFor(interval) {
  if (['1m','2m'].includes(interval)) return '1d';
  if (['5m','15m','30m','60m','90m','1h'].includes(interval)) return '5d';
  if (interval === '1d') return '1y';
  if (interval === '1wk') return '5y';
  return 'max';
}
async function yahooSeries(symbol, interval, outputsize) {
  return cached('yahoo:' + symbol + ':' + interval + ':' + outputsize, 30000, async () => {
    const params = new URLSearchParams({ range: rangeFor(interval), interval: yahooInterval(interval), events: 'div,splits', includePrePost: 'false' });
    const data = await jsonFetch('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(symbol) + '?' + params);
    const result = data?.chart?.result?.[0];
    if (!result) throw new Error(data?.chart?.error?.description || 'No chart data returned for this symbol.');
    const q = result.indicators?.quote?.[0] || {};
    const rows = (result.timestamp || []).map((ts, i) => ({
      time: ts,
      open: q.open?.[i], high: q.high?.[i], low: q.low?.[i], close: q.close?.[i], volume: q.volume?.[i] || 0
    })).filter(x => [x.open,x.high,x.low,x.close].every(Number.isFinite));
    return {
      meta: { symbol: result.meta?.symbol || symbol, currency: result.meta?.currency, exchange: result.meta?.exchangeName, timezone: result.meta?.exchangeTimezoneName, regularMarketPrice: result.meta?.regularMarketPrice, previousClose: result.meta?.chartPreviousClose, source: 'Yahoo Finance public chart endpoint (unofficial preview)', delayed: true, dataStatus: 'unverified' },
      values: rows.slice(-Math.max(50, Math.min(500, outputsize))).map(x => ({ ...x, datetime: new Date(x.time * 1000).toISOString() })),
      status: 'ok'
    };
  });
}
function krakenPair(symbol) {
  const normalized = String(symbol).toUpperCase().replace(/[-/]/g, '').replace(/USDT$/, 'USD');
  const base = normalized.endsWith('USD') ? normalized.slice(0, -3) : normalized;
  const aliases = { BTC: 'XBT', DOGE: 'XDG' };
  return (aliases[base] || base) + 'USD';
}
async function krakenSeries(symbol, interval, outputsize) {
  const minutes = KRAKEN_INTERVALS[interval] || 5;
  const pair = krakenPair(symbol);
  return cached('kraken:' + pair + ':' + minutes + ':' + outputsize, 15000, async () => {
    const params = new URLSearchParams({ pair, interval: String(minutes) });
    const data = await jsonFetch('https://api.kraken.com/0/public/OHLC?' + params);
    if (Array.isArray(data.error) && data.error.length) throw new Error(data.error.join('; '));
    const rows = Object.values(data.result || {}).find(Array.isArray);
    if (!rows || !rows.length) throw new Error('Kraken returned no candles for ' + pair + '.');
    const values = rows.map(x => ({
      time: Number(x[0]), open: Number(x[1]), high: Number(x[2]), low: Number(x[3]),
      close: Number(x[4]), volume: Number(x[6])
    })).filter(x => [x.time,x.open,x.high,x.low,x.close].every(Number.isFinite));
    return {
      meta: { symbol: String(symbol).toUpperCase(), currency: 'USD', exchange: 'Kraken', source: 'Kraken public market data', delayed: false, intervalMinutes: minutes },
      values: values.slice(-Math.max(50, Math.min(500, outputsize))).map(x => ({ ...x, datetime: new Date(x.time * 1000).toISOString() })),
      status: 'ok'
    };
  });
}
async function krakenQuote(symbol) {
  const pair = krakenPair(symbol);
  const data = await jsonFetch('https://api.kraken.com/0/public/Ticker?' + new URLSearchParams({ pair }));
  if (Array.isArray(data.error) && data.error.length) throw new Error(data.error.join('; '));
  const row = Object.values(data.result || {})[0];
  if (!row) throw new Error('Kraken returned no quote for ' + pair + '.');
  const price = Number(row.c?.[0]);
  const open = Number(row.o);
  return {
    symbol: String(symbol).toUpperCase().replace(/USDT$/, 'USD'),
    price,
    change: open > 0 ? (price - open) / open * 100 : 0,
    high: Number(row.h?.[1] || row.h?.[0]),
    low: Number(row.l?.[1] || row.l?.[0]),
    volume: Number(row.v?.[1] || row.v?.[0]),
    source: 'Kraken public market data',
    delayed: false,
    currency: 'USD'
  };
}
async function quote(symbol, market) {
  if (market === 'crypto' || /^[A-Z0-9]{5,}USDT$/.test(symbol) || /^[A-Z0-9]{3,}USD$/.test(symbol)) return krakenQuote(symbol);
  const s = symbol.includes('.') || symbol.startsWith('^') ? symbol : symbol.toUpperCase();
  const data = await jsonFetch('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(s) + '?range=1d&interval=5m');
  const m = data?.chart?.result?.[0]?.meta;
  if (!m) throw new Error('No quote returned for this global symbol.');
  const price = Number(m.regularMarketPrice);
  const prev = Number(m.chartPreviousClose || m.previousClose || price);
  return { symbol: m.symbol, price, change: prev ? (price - prev) / prev * 100 : 0, high: m.regularMarketDayHigh, low: m.regularMarketDayLow, source: 'Yahoo Finance public chart endpoint (unofficial preview)', delayed: true, dataStatus: 'unverified', currency: m.currency };
}

async function supabaseRest(path, options = {}) {
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return null;
  const response = await fetch(base.replace(/\/$/, '') + '/rest/v1/' + path, {
    ...options,
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...(options.headers || {}) },
    signal: AbortSignal.timeout(12000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || body.error || ('Supabase HTTP ' + response.status));
  return body;
}
async function resolveGlobalInstrument(symbol, exchangeMic) {
  const mic = String(exchangeMic || '').toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(mic)) {
    const error = new Error('A valid four-character exchange MIC is required.');
    error.status = 400;
    throw error;
  }
  const rows = await supabaseRest(
    'global_market_instruments?select=id,exchange_mic,symbol,display_name,currency,provider_symbol,isin&exchange_mic=eq.' +
    mic + '&symbol=eq.' + encodeURIComponent(symbol) + '&active=eq.true&limit=1'
  );
  if (rows === null) {
    const error = new Error('Global instrument catalogue is not connected.');
    error.status = 503;
    throw error;
  }
  if (!rows.length) {
    const error = new Error('Instrument is not present in the authorized global catalogue.');
    error.status = 404;
    throw error;
  }
  if (!rows[0].provider_symbol) {
    const error = new Error('Instrument has no verified market-data provider mapping yet.');
    error.status = 409;
    throw error;
  }
  return rows[0];
}
async function globalSearch(query) {
  const q = encodeURIComponent(query);
  const [instruments, indices] = await Promise.all([
    supabaseRest('global_market_instruments?select=exchange_mic,symbol,display_name,asset_class,currency&active=eq.true&or=(symbol.ilike.*' + q + '*,display_name.ilike.*' + q + '*)&order=display_name.asc&limit=25'),
    supabaseRest('global_market_indices?select=exchange_mic,symbol,display_name,category,currency&active=eq.true&or=(symbol.ilike.*' + q + '*,display_name.ilike.*' + q + '*)&order=display_name.asc&limit=10')
  ]);
  if (instruments === null || indices === null) return { quotes: [], configured: false, source: 'global catalogue not connected' };
  const equityResults = instruments.map(row => ({
    symbol: row.symbol,
    name: row.display_name,
    exchange: row.exchange_mic,
    exchange_mic: row.exchange_mic,
    type: row.asset_class,
    quoteType: row.asset_class === 'ETF' ? 'ETF' : 'EQUITY',
    currency: row.currency,
    source: 'authorized global instrument catalogue'
  }));
  const indexResults = indices.map(row => ({
    symbol: row.symbol,
    name: row.display_name,
    exchange: row.exchange_mic,
    exchange_mic: row.exchange_mic,
    type: 'INDEX',
    quoteType: 'INDEX',
    currency: row.currency,
    source: 'authorized global index catalogue'
  }));
  return {
    quotes: [...equityResults, ...indexResults].slice(0, 25),
    configured: true,
    source: 'authorized global reference catalogue'
  };
}
async function readJson(req, limit = 2_000_000) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw new Error('Request body too large.');
  }
  return JSON.parse(body || '{}');
}
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (origin && !ALLOWED_ORIGINS.has(origin)) return send(res, 403, { error: 'Origin not allowed.' }, 'null');
  const corsOrigin = origin || 'null';
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': corsOrigin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin' });
    return res.end();
  }
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
  if (!rateLimit(ip)) return send(res, 429, { error: 'Request limit reached. Wait a moment and retry.' }, corsOrigin);
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && url.pathname === '/api/admin/global-instruments/import') {
    const token = process.env.MARKET_CATALOG_IMPORT_TOKEN;
    if (!token || req.headers.authorization !== 'Bearer ' + token) return send(res, 401, { error: 'Unauthorized catalogue import.' }, corsOrigin);
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return send(res, 503, { error: 'Supabase global catalogue storage is not configured.' }, corsOrigin);
    try {
      const payload = await readJson(req);
      const rows = Array.isArray(payload.instruments) ? payload.instruments : [];
      if (!rows.length || rows.length > 5000) return send(res, 400, { error: 'Provide 1–5000 normalized instruments.' }, corsOrigin);
      const normalized = rows.map(x => ({
        exchange_mic: String(x.exchange_mic || '').trim().toUpperCase(),
        symbol: String(x.symbol || '').trim().toUpperCase(),
        display_name: String(x.display_name || '').trim(),
        asset_class: String(x.asset_class || 'EQUITY').toUpperCase(),
        currency: String(x.currency || '').trim().toUpperCase(),
        isin: x.isin ? String(x.isin).trim().toUpperCase() : null,
        provider_symbol: x.provider_symbol ? String(x.provider_symbol).trim() : null,
        active: x.active !== false,
        source: String(payload.source || 'authorized_reference_import').slice(0,100),
        source_as_of: payload.source_as_of || null,
        metadata: x.metadata && typeof x.metadata === 'object' ? x.metadata : {}
      }));
      if (normalized.some(x => !/^[A-Z0-9]{4}$/.test(x.exchange_mic) || !x.symbol || !x.display_name || !/^[A-Z]{3}$/.test(x.currency) || !['EQUITY','ETF','ADR','REIT','FUND','PREFERRED','WARRANT','OTHER'].includes(x.asset_class))) {
        return send(res, 400, { error: 'Invalid MIC, symbol, display name, currency or asset class.' }, corsOrigin);
      }
      await supabaseRest('global_market_instruments?on_conflict=exchange_mic,symbol', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(normalized)
      });
      return send(res, 200, { status: 'ok', imported: normalized.length, source: payload.source || 'authorized_reference_import', source_as_of: payload.source_as_of || null }, corsOrigin);
    } catch (error) { return send(res, 400, { error: String(error.message || error).slice(0,220) }, corsOrigin); }
  }
  if (req.method === 'POST' && url.pathname === '/api/admin/global-indices/import') {
    const token = process.env.MARKET_CATALOG_IMPORT_TOKEN;
    if (!token || req.headers.authorization !== 'Bearer ' + token) return send(res, 401, { error: 'Unauthorized index import.' }, corsOrigin);
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return send(res, 503, { error: 'Supabase global catalogue storage is not configured.' }, corsOrigin);
    try {
      const payload = await readJson(req);
      const rows = Array.isArray(payload.indices) ? payload.indices : [];
      if (!rows.length || rows.length > 2000) return send(res, 400, { error: 'Provide 1–2,000 normalized indices.' }, corsOrigin);
      const normalized = rows.map(x => ({
        exchange_mic: String(x.exchange_mic || '').trim().toUpperCase(),
        symbol: String(x.symbol || '').trim().toUpperCase(),
        display_name: String(x.display_name || '').trim(),
        category: String(x.category || 'BROAD MARKET').trim().slice(0,80),
        currency: String(x.currency || '').trim().toUpperCase(),
        provider_symbol: x.provider_symbol ? String(x.provider_symbol).trim() : null,
        active: x.active !== false,
        source: String(payload.source || 'authorized_reference_import').slice(0,100),
        source_as_of: payload.source_as_of || null,
        metadata: x.metadata && typeof x.metadata === 'object' ? x.metadata : {}
      }));
      if (normalized.some(x => !/^[A-Z0-9]{4}$/.test(x.exchange_mic) || !x.symbol || !x.display_name || !/^[A-Z]{3}$/.test(x.currency))) {
        return send(res, 400, { error: 'Invalid MIC, symbol, display name or currency.' }, corsOrigin);
      }
      await supabaseRest('global_market_indices?on_conflict=exchange_mic,symbol', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(normalized)
      });
      return send(res, 200, { status: 'ok', imported: normalized.length, source: payload.source || 'authorized_reference_import', source_as_of: payload.source_as_of || null }, corsOrigin);
    } catch (error) { return send(res, 400, { error: String(error.message || error).slice(0,220) }, corsOrigin); }
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' }, corsOrigin);
  if (url.pathname === '/api/market/status') {
    let catalogueConnected = false, mappingAvailable = false;
    try {
      catalogueConnected = await supabaseRest('market_exchanges?select=mic&active=eq.true&limit=1') !== null;
      const mappings = await supabaseRest('global_market_instruments?select=id&active=eq.true&provider_symbol=not.is.null&limit=1');
      mappingAvailable = Array.isArray(mappings) && mappings.length > 0;
    } catch (_) {}
    const licenseConfirmed = process.env.MARKET_DATA_LICENSE_CONFIRMED === 'true';
    let providerAuthValid = false;
    if (xignite.configured()) {
      try {
        const probe = await cached('xignite:list-exchanges', 300000, () => xignite.request('ListExchanges'));
        providerAuthValid = !!probe;
      } catch (_) {}
    }
    const providerReady = xignite.configured() && providerAuthValid && catalogueConnected && mappingAvailable;
    return send(res, 200, {
      status: providerReady ? 'delayed_provider_ready' : 'provider_not_production_ready',
      provider: process.env.MARKET_DATA_PROVIDER || null,
      delayedData: true,
      delayClassification: 'provider-reported; exchange entitlements may differ',
      catalogueConnected,
      mappingAvailable,
      providerAuthValid,
      licensedDisplayConfirmed: licenseConfirmed,
      priceFeedReady: providerReady,
      note: providerReady ? 'Delayed provider authentication and catalogue mappings are available. Per-instrument entitlement and freshness are still checked on each response.' : 'Connect the licensed Xignite global delayed-data feed, confirm display rights, and import verified provider mappings.'
    }, corsOrigin);
  }
  if (url.pathname === '/api/exchanges') {
    try {
      const rows = await supabaseRest('market_exchanges?select=mic,name,country_code,region,timezone,currency,delayed_data_minutes&active=eq.true&order=region.asc,name.asc');
      return send(res, 200, { results: rows || [], configured: rows !== null }, corsOrigin);
    } catch (e) { return send(res, 503, { error: e.message }, corsOrigin); }
  }
  if (url.pathname === '/api/catalog/status') {
    try {
      const rows = await supabaseRest('global_market_instruments?select=id&active=eq.true&limit=1');
      const connected = rows !== null;
      return send(res, 200, {
        configured: connected,
        catalogueAvailable: Array.isArray(rows) && rows.length > 0,
        status: connected ? 'connected' : 'not_configured',
        source: connected ? 'Supabase global market catalogue' : 'global catalogue not configured'
      }, corsOrigin);
    } catch (e) { return send(res, 503, { configured: true, status: 'error', error: e.message }, corsOrigin); }
  }
  if (url.pathname === '/api/indices') {
    try {
      const exchange = (url.searchParams.get('exchange') || 'XNAS').toUpperCase();
      const q = (url.searchParams.get('q') || '').trim();
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 100)));
      if (!/^[A-Z0-9]{4}$/.test(exchange)) return send(res, 400, { error: 'Exchange must be a four-character MIC.' }, corsOrigin);
      const filter = q ? '&or=(symbol.ilike.*' + encodeURIComponent(q) + '*,display_name.ilike.*' + encodeURIComponent(q) + '*)' : '';
      const rows = await supabaseRest('global_market_indices?select=exchange_mic,symbol,display_name,category,currency,provider_symbol,source_as_of&exchange_mic=eq.' + exchange + '&active=eq.true&order=display_name.asc&limit=' + limit + filter);
      return send(res, 200, { results: rows || [], configured: rows !== null, source: rows ? 'Supabase global index catalogue' : 'global catalogue not configured' }, corsOrigin);
    } catch (e) { return send(res, 503, { error: e.message }, corsOrigin); }
  }
  if (url.pathname === '/api/instruments') {
    const exchange = (url.searchParams.get('exchange') || 'XNAS').toUpperCase();
    const type = (url.searchParams.get('type') || 'EQUITY').toUpperCase();
    const q = (url.searchParams.get('q') || '').trim();
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50)));
    if (!/^[A-Z0-9]{4}$/.test(exchange)) return send(res, 400, { error: 'Exchange must be a four-character MIC.' }, corsOrigin);
    if (!['EQUITY','ETF','ADR','REIT','FUND','PREFERRED','WARRANT','OTHER'].includes(type)) return send(res, 400, { error: 'Unsupported asset class.' }, corsOrigin);
    try {
      const filter = q ? '&or=(symbol.ilike.*' + encodeURIComponent(q) + '*,display_name.ilike.*' + encodeURIComponent(q) + '*)' : '';
      const rows = await supabaseRest('global_market_instruments?select=id,exchange_mic,symbol,display_name,asset_class,currency,isin,provider_symbol,source_as_of&exchange_mic=eq.' + exchange + '&asset_class=eq.' + type + '&active=eq.true&order=symbol.asc&limit=' + limit + filter);
      return send(res, 200, { results: rows || [], configured: rows !== null, source: rows ? 'Supabase global instrument master' : 'global catalogue not configured' }, corsOrigin);
    } catch (e) { return send(res, 503, { error: e.message }, corsOrigin); }
  }
  if (url.pathname === '/api/health') return send(res, 200, {
    status: 'ok',
    product: 'ChromeChart Global Market Terminal',
    providers: { equities: xignite.configured() ? 'Xignite Global Delayed Quotes' : null, crypto: 'Kraken public spot REST (separate asset class)' },
    globalCatalogueApi: true,
    providerConfigured: xignite.configured(),
    priceFeedReady: false,
    timestamp: new Date().toISOString()
  }, corsOrigin);
  try {
    let data;
    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim();
      if (q.length < 2 || q.length > 60) return send(res, 400, { error: 'Search query must contain 2–60 characters.' }, corsOrigin);
      data = await globalSearch(q);
    } else if (url.pathname === '/api/series') {
      const symbol = (url.searchParams.get('symbol') || '').trim();
      const market = url.searchParams.get('market') || 'global';
      const interval = url.searchParams.get('interval') || '5m';
      const outputsize = Math.min(500, Math.max(50, Number(url.searchParams.get('outputsize') || 300)));
      if (!validSymbol(symbol)) return send(res, 400, { error: 'Invalid symbol.' }, corsOrigin);
      if (!INTERVALS.has(interval)) return send(res, 400, { error: 'Unsupported interval.' }, corsOrigin);
      if (market === 'crypto') {
        data = await krakenSeries(symbol, interval, outputsize);
      } else if (xignite.configured()) {
        const exchange = (url.searchParams.get('exchange') || 'XNAS').toUpperCase();
        const instrument = await resolveGlobalInstrument(symbol, exchange);
        data = await cached('xignite:series:' + instrument.provider_symbol + ':' + interval + ':' + outputsize, 30000, () => xignite.getSeries(instrument.provider_symbol, interval, outputsize));
        data.meta.symbol = instrument.symbol;
        data.meta.exchangeMic = instrument.exchange_mic;
        data.meta.currency = instrument.currency;
      } else if (process.env.ALLOW_UNOFFICIAL_MARKET_DATA === 'true') {
        data = await yahooSeries(symbol, interval, outputsize);
      } else {
        const e = new Error('Licensed global market-data provider is not connected. Chart pricing is disabled until its feed and display rights are verified.');
        e.status = 503;
        throw e;
      }
    } else if (url.pathname === '/api/quote') {
      const symbol = (url.searchParams.get('symbol') || '').trim();
      const market = url.searchParams.get('market') || 'global';
      if (!validSymbol(symbol)) return send(res, 400, { error: 'Invalid symbol.' }, corsOrigin);
      if (market === 'crypto') {
        data = await quote(symbol, market);
      } else if (xignite.configured()) {
        const exchange = (url.searchParams.get('exchange') || 'XNAS').toUpperCase();
        const instrument = await resolveGlobalInstrument(symbol, exchange);
        data = await cached('xignite:quote:' + instrument.provider_symbol, 15000, () => xignite.getQuote(instrument.provider_symbol));
        data.symbol = instrument.symbol;
        data.exchangeMic = instrument.exchange_mic;
        data.currency = instrument.currency || data.currency;
      } else if (process.env.ALLOW_UNOFFICIAL_MARKET_DATA === 'true') {
        data = await quote(symbol, market);
      } else {
        const e = new Error('Licensed global market-data provider is not connected. Quote pricing is disabled until its feed and display rights are verified.');
        e.status = 503;
        throw e;
      }
    } else if (url.pathname === '/api/quotes') {
      const symbols = (url.searchParams.get('symbols') || '').split(',').map(x => x.trim()).filter(Boolean);
      if (!symbols.length || symbols.length > 10 || symbols.some(x => !validSymbol(x))) return send(res, 400, { error: 'Provide 1–10 valid comma-separated symbols.' }, corsOrigin);
      const market = url.searchParams.get('market') || 'global';
      const exchange = (url.searchParams.get('exchange') || 'XNAS').toUpperCase();
      if (market === 'crypto') {
        data = await Promise.all(symbols.map(async symbol => { try { return await quote(symbol, market); } catch (e) { return { symbol, error: e.message }; } }));
      } else if (xignite.configured()) {
        data = await Promise.all(symbols.map(async symbol => {
          try {
            const instrument = await resolveGlobalInstrument(symbol, exchange);
            const result = await xignite.getQuote(instrument.provider_symbol);
            return { ...result, symbol: instrument.symbol, exchangeMic: instrument.exchange_mic, currency: instrument.currency || result.currency };
          } catch (e) { return { symbol, error: e.message }; }
        }));
      } else {
        const e = new Error('Licensed global market-data provider is not connected.');
        e.status = 503;
        throw e;
      }
    } else return send(res, 404, { error: 'Unknown API route.' }, corsOrigin);
    return send(res, 200, data, corsOrigin);
  } catch (err) {
    const message = String(err?.message || 'Unknown data-source error');
    return send(res, err.status || 502, { error: message.slice(0, 220) }, corsOrigin);
  }
});
server.listen(PORT, '0.0.0.0', () => console.log('ChromeChart global market-data API listening on port ' + PORT));
