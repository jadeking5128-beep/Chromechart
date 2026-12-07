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
