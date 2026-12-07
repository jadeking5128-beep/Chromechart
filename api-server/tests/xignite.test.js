'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const provider = require('../providers/xignite');

test('provider remains disabled unless provider, token and display entitlement are configured', () => {
  assert.equal(provider.configured({ MARKET_DATA_PROVIDER: 'xignite', XIGNITE_API_TOKEN: 'token', MARKET_DATA_LICENSE_CONFIRMED: 'true' }), true);
  assert.equal(provider.configured({ MARKET_DATA_PROVIDER: 'xignite', XIGNITE_API_TOKEN: 'token', MARKET_DATA_LICENSE_CONFIRMED: 'false' }), false);
  assert.equal(provider.configured({ MARKET_DATA_PROVIDER: 'other', XIGNITE_API_TOKEN: 'token', MARKET_DATA_LICENSE_CONFIRMED: 'true' }), false);
});

test('local exchange timestamps normalize to UTC using the reported offset', () => {
  const epoch = provider.epochFromLocal('2026-12-07', '10:00:00', -5);
  assert.equal(new Date(epoch * 1000).toISOString(), '2026-12-07T15:00:00.000Z');
});

test('nullable numeric fields remain null instead of becoming zero', () => {
  assert.equal(provider.numeric(null), null);
  assert.equal(provider.numeric(undefined), null);
  assert.equal(provider.numeric(''), null);
  assert.equal(provider.numeric('12.5'), 12.5);
});

test('quote normalization preserves price, currency, MIC and provider delay metadata', () => {
  const quote = provider.normalizeQuote({
    Last: 101.25,
    PreviousClose: 100,
    Change: 1.25,
    PercentChangeFromPreviousClose: 1.25,
    Open: 100.5,
    High: 102,
    Low: 99.8,
    Volume: 12000,
    Date: '2026-12-07',
    Time: '10:00:00',
    UTCOffset: -5,
    Common: { Delay: 15 },
    Security: { Symbol: 'MSFT', Currency: 'USD', Market: 'NASDAQ' }
  });
  assert.equal(quote.price, 101.25);
  assert.equal(quote.currency, 'USD');
  assert.equal(quote.exchange, 'NASDAQ');
  assert.equal(quote.delayed, true);
  assert.equal(quote.providerDelay, 15);
  assert.equal(quote.sourceTimestamp, '2026-12-07T15:00:00.000Z');
});

test('chart bars normalize and sort into OHLCV candles', async () => {
  const oldFetch = global.fetch;
  const oldToken = process.env.XIGNITE_API_TOKEN;
  process.env.XIGNITE_API_TOKEN = 'unit-test-token';
  let requestedUrl;
  global.fetch = async url => {
    requestedUrl = new URL(url);
    return new Response(JSON.stringify({
      Common: { Outcome: 'Success', Delay: 15 },
      Security: { Symbol: 'MSFT', Currency: 'USD', Market: 'NASDAQ' },
      ChartBars: [
        { StartDate: '2026-12-07', StartTime: '10:05:00', UTCOffset: -5, Open: 101, High: 103, Low: 100, Close: 102, Volume: 200 },
        { StartDate: '2026-12-07', StartTime: '10:00:00', UTCOffset: -5, Open: 100, High: 102, Low: 99, Close: 101, Volume: 150 }
      ]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await provider.getSeries('MSFT', '5m', 100);
    assert.equal(requestedUrl.pathname, '/v3/xGlobalQuotes/GetChartBars');
    assert.equal(requestedUrl.searchParams.get('_token'), 'unit-test-token');
    assert.equal(result.values.length, 2);
    assert.ok(result.values[0].time < result.values[1].time);
    assert.equal(result.values[0].open, 100);
    assert.equal(result.meta.delayed, true);
    assert.equal(result.meta.currency, 'USD');
  } finally {
    global.fetch = oldFetch;
    if (oldToken === undefined) delete process.env.XIGNITE_API_TOKEN;
    else process.env.XIGNITE_API_TOKEN = oldToken;
  }
});

test('delayed quote request uses the global delayed quote operation', async () => {
  const oldFetch = global.fetch;
  const oldToken = process.env.XIGNITE_API_TOKEN;
  process.env.XIGNITE_API_TOKEN = 'unit-test-token';
  let requestedUrl;
  global.fetch = async url => {
    requestedUrl = new URL(url);
    return new Response(JSON.stringify({
      Common: { Outcome: 'Success', Delay: 15 },
      Date: '2026-12-07',
      Time: '10:00:00',
      UTCOffset: -5,
      Last: 101.25,
      PreviousClose: 100,
      Security: { Symbol: 'MSFT', Currency: 'USD', Market: 'NASDAQ' }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await provider.getQuote('MSFT');
    assert.equal(requestedUrl.pathname, '/v3/xGlobalQuotes/GetGlobalDelayedQuote');
    assert.equal(result.price, 101.25);
    assert.equal(result.delayed, true);
    assert.equal(result.exchange, 'NASDAQ');
  } finally {
    global.fetch = oldFetch;
    if (oldToken === undefined) delete process.env.XIGNITE_API_TOKEN;
    else process.env.XIGNITE_API_TOKEN = oldToken;
  }
});
