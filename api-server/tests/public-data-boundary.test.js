'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const kraken = require('../providers/kraken');

test('strict public-data mode contains no paid or credentialed provider adapters', () => {
  assert.equal(source.includes('XIGNITE_API_TOKEN'), false);
  assert.equal(source.includes('SUPABASE_SERVICE_ROLE_KEY'), false);
  assert.equal(source.includes('SUPABASE_ANON_KEY'), false);
  assert.equal(source.includes('TWELVE_DATA_API_KEY'), false);
  assert.equal(source.includes('query1.finance.yahoo.com'), false);
});

test('global equities remain hosted-widget-only and never become scanner data', () => {
  assert.equal(source.includes('hosted_widget_display_only'), true);
  assert.equal(source.includes('Programmatic equity candles are disabled in strict no-key mode.'), true);
  assert.equal(source.includes('Kraken public spot REST'), true);
});

test('Kraken pair symbols normalize BTC and DOGE aliases', () => {
  assert.equal(kraken.canonicalSymbol('BTC/USD'), 'XBTUSD');
  assert.equal(kraken.canonicalSymbol('DOGEUSD'), 'XDGUSD');
  assert.equal(kraken.canonicalSymbol('ETHUSDT'), 'ETHUSD');
  assert.equal(kraken.displaySymbol({ wsname: 'XBT/USD', altname: 'XBTUSD' }), 'BTCUSD');
  assert.equal(kraken.displaySymbol({ wsname: 'XDG/USD', altname: 'XDGUSD' }), 'DOGEUSD');
});

test('Kraken candle normalization rejects invalid OHLC and deduplicates timestamps', () => {
  const rows = [
    [1764540000, '10', '12', '9', '11', '10.5', '100', 10],
    [1764540000, '10', '13', '9', '12', '11', '120', 11],
    [1764540300, '10', '9', '8', '11', '10', '100', 9],
    [1764540600, '10', '12', '9', '11', '10', '-1', 8]
  ];
  const values = kraken.normalizeCandles(rows);
  assert.equal(values.length, 1);
  assert.equal(values[0].high, 13);
  assert.equal(values[0].volume, 120);
});

test('Kraken candle normalization rejects missing or malformed volume instead of fabricating zero', () => {
  const rows = [
    [1764540000, '10', '12', '9', '11', '10.5'],
    [1764540300, '10', '12', '9', '11', '10.5', 'not-a-number'],
    [1764540600, '10', '12', '9', '11', '10.5', '']
  ];
  assert.deepEqual(kraken.normalizeCandles(rows), []);
});

test('Kraken candles are sorted by source timestamp', () => {
  const rows = [
    [1764540300, '11', '13', '10', '12', '12', '80', 7],
    [1764540000, '10', '12', '9', '11', '10.5', '100', 10]
  ];
  const values = kraken.normalizeCandles(rows);
  assert.equal(values.length, 2);
  assert.ok(values[0].time < values[1].time);
});

test('Kraken interval mapping exposes exact supported source intervals only', () => {
  assert.deepEqual({ ...kraken.INTERVALS }, {
    '1m': 1, '5m': 5, '15m': 15, '30m': 30,
    '1h': 60, '4h': 240, '1d': 1440, '1wk': 10080, '15d': 21600
  });
  for (const unsupported of ['1s', '2m', '90m', '5d', '1mo', '3mo']) {
    assert.equal(kraken.INTERVALS[unsupported], undefined, unsupported + ' must not silently map to another interval');
  }
});

test('Kraken ticker quote does not claim source freshness when no source timestamp exists', () => {
  const quote = kraken.normalizeQuote({
    c: ['123.45'],
    o: '120',
    h: ['124', '125'],
    l: ['118', '117'],
    v: ['100', '200']
  }, { symbol: 'BTCUSD' }, '2026-12-08T07:00:00.000Z');

  assert.equal(quote.price, 123.45);
  assert.ok(Math.abs(quote.change - 2.875) < 1e-10);
  assert.equal(quote.high, 125);
  assert.equal(quote.low, 117);
  assert.equal(quote.volume, 200);
  assert.equal(quote.sourceTimestamp, null);
  assert.equal(quote.receivedAt, '2026-12-08T07:00:00.000Z');
  assert.equal(quote.freshness, 'unverified');
  assert.equal(quote.delayed, null);
  assert.match(quote.timestampMeaning, /does not provide a source timestamp/);
});

test('Kraken ticker quote rejects a missing or non-positive last price', () => {
  assert.throws(
    () => kraken.normalizeQuote({ c: ['0'], o: '100' }, { symbol: 'BTCUSD' }, '2026-12-08T07:00:00.000Z'),
    error => error.status === 502
  );
});

test('Kraken ticker rejects malformed field shapes instead of parsing the first character of strings', () => {
  const valid = { c: ['123.45'], o: '120', h: ['124', '125'], l: ['118', '117'], v: ['100', '200'] };
  for (const malformed of [
    { ...valid, c: '123.45' },
    { ...valid, h: '124,125' },
    { ...valid, l: '118,117' },
    { ...valid, v: '100,200' },
    { ...valid, v: ['100', '-1'] },
    { ...valid, o: '0' }
  ]) {
    assert.throws(
      () => kraken.normalizeQuote(malformed, { symbol: 'BTCUSD' }, '2026-12-16T07:00:00.000Z'),
      error => error.status === 502 && /invalid ticker payload/.test(error.message)
    );
  }
});

test('Kraken ticker preserves a legitimate zero-volume snapshot', () => {
  const quote = kraken.normalizeQuote({
    c: ['123.45'], o: '120', h: ['124', '125'], l: ['118', '117'], v: ['0', '0']
  }, { symbol: 'BTCUSD' }, '2026-12-16T07:00:00.000Z');
  assert.equal(quote.volume, 0);
});


test('Kraken request wrapper maps timeout and network failures to explicit gateway errors', async () => {
  const timeout = Object.assign(new Error('deadline exceeded'), { name: 'TimeoutError' });
  await assert.rejects(
    kraken.fetchJson('Ticker', {}, async () => { throw timeout; }),
    error => error.status === 504 && /timed out/.test(error.message)
  );
  await assert.rejects(
    kraken.fetchJson('Ticker', {}, async () => { throw new Error('socket reset'); }),
    error => error.status === 502 && /request failed/.test(error.message)
  );
});

test('Kraken request wrapper preserves upstream rate limiting', async () => {
  await assert.rejects(
    kraken.fetchJson('Ticker', {}, async () => ({
      ok: false, status: 429, json: async () => ({ error: [] })
    })),
    error => error.status === 429 && /HTTP 429/.test(error.message)
  );
});

test('Kraken request wrapper rejects malformed JSON and provider error payloads', async () => {
  await assert.rejects(
    kraken.fetchJson('Ticker', {}, async () => ({
      ok: true, status: 200, json: async () => { throw new SyntaxError('invalid JSON'); }
    })),
    error => error.status === 502 && /invalid response/.test(error.message)
  );
  await assert.rejects(
    kraken.fetchJson('Ticker', {}, async () => ({
      ok: true, status: 200, json: async () => ({ error: ['EGeneral:Temporary lockout'] })
    })),
    error => error.status === 502 && /Temporary lockout/.test(error.message)
  );
});

test('Kraken request wrapper rejects a success response with a non-array error field', async () => {
  await assert.rejects(
    kraken.fetchJson('Ticker', {}, async () => ({
      ok: true, status: 200, json: async () => ({ error: 'unexpected' })
    })),
    error => error.status === 502 && /invalid response/.test(error.message)
  );
});


test('Kraken empty ticker response is rejected as an upstream data error', () => {
  assert.throws(
    () => kraken.normalizeQuote(undefined, { symbol: 'BTCUSD' }, '2026-12-10T07:00:00.000Z'),
    error => error.status === 502 && /no ticker/.test(error.message)
  );
});

test('Kraken pair catalogue failure is not cached and a later request can recover', async () => {
  let calls = 0;
  const failedFetch = async () => {
    calls += 1;
    return { ok: true, status: 200, json: async () => ({ error: ['EGeneral:Temporary lockout'] }) };
  };
  await assert.rejects(
    kraken.getPairs(failedFetch),
    error => error.status === 502 && /Temporary lockout/.test(error.message)
  );

  const recoveredFetch = async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        error: [],
        result: {
          XXBTZUSD: { altname: 'XBTUSD', wsname: 'XBT/USD' },
          XETHZUSD: { altname: 'ETHUSD', wsname: 'ETH/USD' }
        }
      })
    };
  };
  const pairs = await kraken.getPairs(recoveredFetch);
  assert.equal(calls, 2);
  assert.deepEqual(pairs.map(pair => pair.symbol), ['BTCUSD', 'ETHUSD']);
  assert.equal((await kraken.getPairs(async () => {
    throw new Error('cached catalogue should not refetch');
  })).length, 2);
});

test('Kraken HTTP server errors and non-JSON error bodies map to gateway failures', async () => {
  await assert.rejects(
    kraken.fetchJson('AssetPairs', {}, async () => ({
      ok: false, status: 503, json: async () => ({ error: [] })
    })),
    error => error.status === 502 && /HTTP 503/.test(error.message)
  );
  await assert.rejects(
    kraken.fetchJson('AssetPairs', {}, async () => ({
      ok: false, status: 502, json: async () => { throw new SyntaxError('not JSON'); }
    })),
    error => error.status === 502 && /HTTP 502/.test(error.message)
  );
});


test('Kraken series metadata never labels the newest OHLC candle as verified live or complete', () => {
  const values = kraken.normalizeCandles([
    [1764540000, '10', '12', '9', '11', '10.5', '100', 10],
    [1764540300, '11', '13', '10', '12', '12', '80', 7]
  ]);
  const meta = kraken.seriesMetadata('BTCUSD', 5, values, '2026-12-17T07:00:00.000Z');
  assert.equal(meta.receivedAt, '2026-12-17T07:00:00.000Z');
  assert.equal(meta.latestCandleOpenTime, new Date(1764540300 * 1000).toISOString());
  assert.equal(meta.intervalMinutes, 5);
  assert.equal(meta.latestCandleMayBeForming, true);
  assert.equal(meta.freshness, 'unverified');
  assert.equal(meta.delayed, null);
  assert.match(meta.timestampMeaning, /does not identify whether the newest candle is complete/);
});

test('Kraken series metadata handles an empty normalized series without inventing a timestamp', () => {
  const meta = kraken.seriesMetadata('BTCUSD', 60, [], '2026-12-17T07:00:00.000Z');
  assert.equal(meta.latestCandleOpenTime, null);
  assert.equal(meta.latestCandleMayBeForming, true);
  assert.equal(meta.freshness, 'unverified');
  assert.equal(meta.delayed, null);
});
