'use strict';

const BASE = 'https://api.kraken.com/0/public';
const INTERVALS = Object.freeze({
  '1m': 1, '5m': 5, '15m': 15, '30m': 30,
  '1h': 60, '4h': 240, '1d': 1440, '1wk': 10080, '15d': 21600
});
const cache = new Map();
let pairCataloguePromise = null;

function cacheGet(key, ttl, loader) {
  const row = cache.get(key);
  if (row && row.expires > Date.now()) return Promise.resolve(row.value);
  return Promise.resolve().then(loader).then(value => {
    cache.set(key, { value, expires: Date.now() + ttl });
    if (cache.size > 800) cache.delete(cache.keys().next().value);
    return value;
  });
}

async function fetchJson(path, params = {}, fetchImpl = fetch) {
  const url = new URL(BASE + '/' + path);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'ChromeChart/1.0 public-market-data' },
      signal: AbortSignal.timeout(12000)
    });
  } catch (cause) {
    const error = new Error(cause?.name === 'TimeoutError' || cause?.name === 'AbortError'
      ? 'Kraken public data request timed out.'
      : 'Kraken public data request failed.');
    error.status = cause?.name === 'TimeoutError' || cause?.name === 'AbortError' ? 504 : 502;
    error.cause = cause;
    throw error;
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error('Kraken public data returned HTTP ' + response.status + '.');
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  if (!payload || !Array.isArray(payload.error) || payload.error.length) {
    const providerErrors = Array.isArray(payload?.error) ? payload.error.join('; ') : '';
    const error = new Error(providerErrors || 'Kraken returned an invalid response.');
    error.status = 502;
    throw error;
  }
  return payload.result || {};
}

function canonicalSymbol(value) {
  let symbol = String(value || '').trim().toUpperCase().replace(/[\s\/_-]/g, '');
  if (symbol.endsWith('USDT')) symbol = symbol.slice(0, -4) + 'USD';
  if (symbol.endsWith('USD')) {
    const base = symbol.slice(0, -3);
    if (base === 'BTC') symbol = 'XBTUSD';
    if (base === 'DOGE') symbol = 'XDGUSD';
  }
  return symbol;
}

function displaySymbol(pair) {
  const name = String(pair?.wsname || pair?.altname || '').toUpperCase();
  const [rawBase, rawQuote] = name.includes('/') ? name.split('/') : [name.replace(/USD$/, ''), 'USD'];
  const aliases = { XBT: 'BTC', XDG: 'DOGE' };
  const base = aliases[rawBase] || rawBase;
  const quote = rawQuote === 'ZUSD' ? 'USD' : rawQuote;
  return base + quote;
}

function mapPair(key, pair) {
  const symbol = displaySymbol(pair);
  return {
    symbol,
    name: symbol.slice(0, -3) + ' / USD',
    apiSymbol: pair.altname || key,
    exchange: 'Kraken',
    quoteType: 'CRYPTOCURRENCY',
    currency: 'USD',
    source: 'Kraken public AssetPairs catalogue'
  };
}

async function getPairs(fetchImpl = fetch) {
  return cacheGet('asset-pairs', 60 * 60 * 1000, async () => {
    if (!pairCataloguePromise) {
      pairCataloguePromise = fetchJson('AssetPairs', {}, fetchImpl).then(result => {
        const rows = Object.entries(result).map(([key, pair]) => mapPair(key, pair))
          .filter(row => /^[A-Z0-9]{4,20}$/.test(row.symbol) && row.symbol.endsWith('USD'));
        const unique = new Map(rows.map(row => [row.symbol, row]));
        return [...unique.values()].sort((a, b) => a.symbol.localeCompare(b.symbol));
      }).finally(() => { pairCataloguePromise = null; });
    }
    return pairCataloguePromise;
  });
}

async function resolvePair(input) {
  const symbol = canonicalSymbol(input);
  const pairs = await getPairs();
  const found = pairs.find(row => canonicalSymbol(row.symbol) === symbol || canonicalSymbol(row.apiSymbol) === symbol);
  if (!found) {
    const error = new Error('This USD pair is not listed in Kraken public spot markets.');
    error.status = 404;
    throw error;
  }
  return found;
}

function numeric(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

function normalizeCandles(rows) {
  const byTime = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const time = numeric(row?.[0]);
    const open = numeric(row?.[1]), high = numeric(row?.[2]), low = numeric(row?.[3]);
    const close = numeric(row?.[4]), volume = numeric(row?.[6]);
    if ([time, open, high, low, close, volume].some(value => value === null)) continue;
    if (time <= 0 || open <= 0 || high <= 0 || low <= 0 || close <= 0 || volume < 0) continue;
    if (high < Math.max(open, close, low) || low > Math.min(open, close, high)) continue;
    byTime.set(time, { time, open, high, low, close, volume });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

async function getSeries(symbol, interval = '1d', outputsize = 300) {
  const minutes = INTERVALS[interval];
  if (!minutes) {
    const error = new Error('Unsupported Kraken chart interval.');
    error.status = 400;
    throw error;
  }
  const pair = await resolvePair(symbol);
  const size = Math.max(50, Math.min(500, Number(outputsize) || 300));
  return cacheGet('series:' + pair.apiSymbol + ':' + minutes + ':' + size, 15000, async () => {
    const result = await fetchJson('OHLC', { pair: pair.apiSymbol, interval: minutes });
    const rows = Object.values(result).find(Array.isArray);
    const values = normalizeCandles(rows);
    if (!values.length) {
      const error = new Error('Kraken returned no valid candles for ' + pair.symbol + '.');
      error.status = 502;
      throw error;
    }
    return {
      meta: seriesMetadata(pair.symbol, minutes, values),
      values: values.slice(-size).map(row => ({ ...row, datetime: new Date(row.time * 1000).toISOString() })),
      status: 'ok'
    };
  });
}

function seriesMetadata(symbol, intervalMinutes, values, receivedAt = new Date().toISOString()) {
  const latest = values.at(-1);
  return {
    symbol,
    currency: 'USD',
    exchange: 'Kraken',
    source: 'Kraken public spot REST',
    receivedAt,
    latestCandleOpenTime: latest ? new Date(latest.time * 1000).toISOString() : null,
    intervalMinutes,
    latestCandleMayBeForming: true,
    freshness: 'unverified',
    delayed: null,
    timestampMeaning: 'Candle time is its source open time. Kraken OHLC does not identify whether the newest candle is complete; treat the newest candle as potentially forming.',
    historyLimit: 'Kraken OHLC returns at most 720 recent candles'
  };
}

function normalizeQuote(row, pair, receivedAt = new Date().toISOString()) {
  if (!row) {
    const error = new Error('Kraken returned no ticker for ' + pair.symbol + '.');
    error.status = 502;
    throw error;
  }
  const price = Array.isArray(row.c) ? numeric(row.c[0]) : null;
  const open = numeric(row.o);
  const high = Array.isArray(row.h) ? (numeric(row.h[1]) ?? numeric(row.h[0])) : null;
  const low = Array.isArray(row.l) ? (numeric(row.l[1]) ?? numeric(row.l[0])) : null;
  const volume = Array.isArray(row.v) ? (numeric(row.v[1]) ?? numeric(row.v[0])) : null;
  if (!(price > 0) || !(open > 0) || !(high > 0) || !(low > 0) || volume === null || volume < 0) {
    const error = new Error('Kraken returned an invalid ticker payload.');
    error.status = 502;
    throw error;
  }
  return {
    symbol: pair.symbol,
    price,
    change: (price - open) / open * 100,
    high,
    low,
    volume,
    currency: 'USD',
    exchange: 'Kraken',
    source: 'Kraken public spot REST',
    sourceTimestamp: null,
    receivedAt,
    freshness: 'unverified',
    timestampMeaning: 'Kraken Ticker does not provide a source timestamp; receivedAt is local retrieval time only.',
    delayed: null
  };
}

async function getQuote(symbol) {
  const pair = await resolvePair(symbol);
  return cacheGet('ticker:' + pair.apiSymbol, 5000, async () => {
    const result = await fetchJson('Ticker', { pair: pair.apiSymbol });
    return normalizeQuote(Object.values(result)[0], pair);
  });
}

async function searchPairs(query, limit = 25) {
  const q = String(query || '').trim().toUpperCase();
  const pairs = await getPairs();
  return pairs.filter(row => row.symbol.includes(q) || row.name.toUpperCase().includes(q))
    .slice(0, Math.max(1, Math.min(50, limit)));
}

module.exports = {
  INTERVALS, canonicalSymbol, displaySymbol, mapPair, normalizeCandles, seriesMetadata, normalizeQuote, fetchJson,
  getPairs, resolvePair, getSeries, getQuote, searchPairs
};
