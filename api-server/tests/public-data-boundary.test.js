'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

test('unofficial Yahoo Finance equity fallback is absent', () => {
  assert.equal(source.includes('query1.finance.yahoo.com'), false);
  assert.equal(source.includes('yahooSeries'), false);
  assert.equal(source.includes('ALLOW_UNOFFICIAL_MARKET_DATA'), false);
});

test('global equity API routes retain the licensed-provider gate', () => {
  assert.equal(source.includes('Licensed global market-data provider is not connected.'), true);
  assert.equal(source.includes('Global equity quotes are not available from this API.'), true);
});

test('crypto market data remains on Kraken public endpoints', () => {
  assert.equal(source.includes('https://api.kraken.com/0/public/OHLC'), true);
  assert.equal(source.includes('https://api.kraken.com/0/public/Ticker'), true);
});

const xignite = require('../providers/xignite');

test('Xignite is disabled unless provider, token and license confirmation are all present', () => {
  assert.equal(xignite.configured({ MARKET_DATA_PROVIDER: 'xignite', XIGNITE_API_TOKEN: 'token' }), false);
  assert.equal(xignite.configured({ MARKET_DATA_PROVIDER: 'xignite', XIGNITE_API_TOKEN: 'token', MARKET_DATA_LICENSE_CONFIRMED: 'true' }), true);
  assert.equal(xignite.configured({ MARKET_DATA_PROVIDER: 'other', XIGNITE_API_TOKEN: 'token', MARKET_DATA_LICENSE_CONFIRMED: 'true' }), false);
});

test('Xignite candle normalization removes invalid bars and deduplicates timestamps', () => {
  const rows = [
    { StartDate: '2026-12-01', StartTime: '10:00', UTCOffset: 0, Open: 10, High: 12, Low: 9, Close: 11, Volume: 100 },
    { StartDate: '2026-12-01', StartTime: '10:00', UTCOffset: 0, Open: 10, High: 13, Low: 9, Close: 12, Volume: 120 },
    { StartDate: '2026-12-01', StartTime: '10:05', UTCOffset: 0, Open: 10, High: 9, Low: 8, Close: 11, Volume: 100 },
    { StartDate: '2026-12-01', StartTime: '10:10', UTCOffset: 0, Open: 10, High: 12, Low: 9, Close: 11, Volume: -1 }
  ];
  const result = xignite.normalizeCandles(rows, 'TEST');
  assert.equal(result.length, 1);
  assert.equal(result[0].high, 13);
  assert.equal(result[0].volume, 120);
});

test('Xignite candle normalization sorts bars by source timestamp', () => {
  const rows = ['10:05','10:00'].map((time, i) => ({
    StartDate: '2026-12-01', StartTime: time, UTCOffset: 0,
    Open: 10+i, High: 12+i, Low: 9+i, Close: 11+i, Volume: 100
  }));
  const result = xignite.normalizeCandles(rows, 'TEST');
  assert.equal(result.length, 2);
  assert.ok(result[0].time < result[1].time);
});


const supabaseAccess = require('../providers/supabase-access');

test('Supabase catalogue reads prefer the public anon key', () => {
  const credentials = supabaseAccess.getCredentials('GET', {
    SUPABASE_URL: 'https://example.supabase.co/',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key'
  });
  assert.deepEqual(credentials, { base: 'https://example.supabase.co', key: 'anon-key' });
});

test('Supabase writes require the service-role key', () => {
  assert.equal(supabaseAccess.getCredentials('POST', {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-key'
  }), null);
  assert.deepEqual(supabaseAccess.getCredentials('POST', {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key'
  }), { base: 'https://example.supabase.co', key: 'service-key' });
});

test('Supabase read access retains service-role compatibility when no anon key is set', () => {
  assert.deepEqual(supabaseAccess.getCredentials('GET', {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key'
  }), { base: 'https://example.supabase.co', key: 'service-key' });
});
