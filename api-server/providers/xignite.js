'use strict';

const BASE_URL = 'https://globalquotes.xignite.com/v3/xGlobalQuotes';
const INTERVALS = Object.freeze({
  '1m': ['Minutes', 1],
  '5m': ['Minutes', 5],
  '15m': ['Minutes', 15],
  '30m': ['Minutes', 30],
  '60m': ['Minutes', 60],
  '1h': ['Minutes', 60],
  '1d': ['Days', 1],
  '1wk': ['Days', 7],
  '1mo': ['Days', 30]
});

function configured(env = process.env) {
  return env.MARKET_DATA_PROVIDER === 'xignite'
    && Boolean(env.XIGNITE_API_TOKEN)
    && env.MARKET_DATA_LICENSE_CONFIRMED === 'true';
}

async function request(operation, params = {}, env = process.env) {
  const token = env.XIGNITE_API_TOKEN;
  if (!token) {
    const error = new Error('Xignite API token is not configured.');
    error.status = 503;
    throw error;
  }
  const url = new URL(BASE_URL + '/' + operation);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  url.searchParams.set('_token', token);
  
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error('Market-data provider returned HTTP ' + response.status + '.');
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  if (!payload || (payload.Common?.Outcome && payload.Common.Outcome !== 'Success')) {
    const message = payload?.Common?.Message || payload?.Common?.Outcome || 'Provider returned an invalid response.';
    const error = new Error(String(message).slice(0, 180));
    error.status = 502;
    throw error;
  }
  return payload;
}

function epochFromLocal(date, time, utcOffset) {
  if (!date || !time) return null;
  const normalizedTime = String(time).length === 5 ? String(time) + ':00' : String(time);
  const localAsUtc = Date.parse(String(date) + 'T' + normalizedTime + 'Z');
  if (!Number.isFinite(localAsUtc)) return null;
  const offsetHours = Number(utcOffset || 0);
  return Math.floor((localAsUtc - offsetHours * 3600000) / 1000);
}

function numeric(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

function normalizeQuote(payload) {
  const q = payload || {};
  const last = numeric(q.Last);
  const previous = numeric(q.PreviousClose);
  if (last === null) {
    const error = new Error('Provider quote did not contain a valid last price.');
    error.status = 502;
    throw error;
  }
  return {
    symbol: q.Security?.Symbol || q.Symbol || null,
    price: last,
    previousClose: Number.isFinite(previous) ? previous : null,
    change: numeric(q.Change),
    changePercent: numeric(q.PercentChangeFromPreviousClose),
    open: numeric(q.Open),
    high: numeric(q.High),
    low: numeric(q.Low),
    volume: numeric(q.Volume),
    currency: q.Security?.Currency || q.Currency || null,
    exchange: q.Security?.Market || q.Market || null,
    sourceTimestamp: q.Date && q.Time && Number.isFinite(epochFromLocal(q.Date, q.Time, q.UTCOffset)) ? new Date(epochFromLocal(q.Date, q.Time, q.UTCOffset) * 1000).toISOString() : null,
    providerDelay: numeric(q.Common?.Delay),
    delayed: true,
    source: 'Xignite Global Delayed Quotes',
    dataStatus: 'provider_reported_delayed'
  };
}

async function getQuote(identifier) {
  const payload = await request('GetGlobalDelayedQuote', {
    Identifier: identifier,
    IdentifierType: 'Symbol'
  });
  const result = normalizeQuote(payload);
  if (payload.Common?.Delay != null) result.delayMinutes = Number(payload.Common.Delay);
  return result;
}

function normalizeCandles(rows, identifier) {
  const byTime = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const time = epochFromLocal(row.StartDate, row.StartTime, row.UTCOffset);
    const open = numeric(row.Open), high = numeric(row.High), low = numeric(row.Low), close = numeric(row.Close);
    const volume = numeric(row.Volume) ?? 0;
    if (!Number.isFinite(time) || [open, high, low, close, volume].some(v => v === null)) continue;
    if (open <= 0 || high <= 0 || low <= 0 || close <= 0 || volume < 0) continue;
    if (high < Math.max(open, close, low) || low > Math.min(open, close, high)) continue;
    byTime.set(time, { time, open, high, low, close, volume });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

async function getSeries(identifier, interval, outputsize = 300) {
  const selected = INTERVALS[interval];
  if (!selected) {
    const error = new Error('Unsupported chart interval for Xignite.');
    error.status = 400;
    throw error;
  }
  const now = new Date();
  const daysByInterval = { '1m': 1, '5m': 5, '15m': 10, '30m': 20, '60m': 45, '1h': 45, '1d': 730, '1wk': 3650, '1mo': 7300 };
  const start = new Date(now.getTime() - (daysByInterval[interval] || 30) * 86400000);
  const payload = await request('GetChartBars', {
    Identifier: identifier,
    IdentifierType: 'Symbol',
    StartTime: start.toISOString(),
    EndTime: now.toISOString(),
    Precision: selected[0],
    Period: selected[1],
    AdjustmentMethod: 'Split',
    IncludeExtended: false
  });
  const values = normalizeCandles(payload.ChartBars, identifier);
  if (!values.length) {
    const error = new Error('Provider returned no valid chart bars for this instrument and interval.');
    error.status = 502;
    throw error;
  }
  return {
    meta: {
      symbol: payload.Security?.Symbol || identifier,
      currency: payload.Security?.Currency || values.currency || null,
      exchange: payload.Security?.Market || null,
      source: 'Xignite Global Delayed Quotes',
      delayed: true,
      providerDelay: numeric(payload.Common?.Delay),
      dataStatus: 'provider_reported_delayed',
      adjustment: 'split-adjusted'
    },
    values: values.slice(-Math.max(50, Math.min(500, outputsize))).map(row => ({
      ...row,
      datetime: new Date(row.time * 1000).toISOString()
    })),
    status: 'ok'
  };
}

module.exports = { configured, request, epochFromLocal, numeric, normalizeQuote, normalizeCandles, getQuote, getSeries };
