'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

test('unofficial Yahoo Finance equity fallback is absent', () => {
  assert.doesNotMatch(source, /query1\\.finance\\.yahoo\\.com|yahooSeries|ALLOW_UNOFFICIAL_MARKET_DATA/);
});

test('global equity API routes retain the licensed-provider gate', () => {
  assert.match(source, /Licensed global market-data provider is not connected/);
  assert.match(source, /Global equity quotes are not available from this API/);
});

test('crypto market data remains on Kraken public endpoints', () => {
  assert.match(source, /https:\\/\\/api\\.kraken\\.com\\/0\\/public\\/OHLC/);
  assert.match(source, /https:\\/\\/api\\.kraken\\.com\\/0\\/public\\/Ticker/);
});
