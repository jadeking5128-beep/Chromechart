'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');

function extractFunction(name) {
  const match = html.match(new RegExp('^function\\s+' + name + '\\s*\\([^\\n]*
  assert.ok(match, 'Expected production function ' + name + ' in index.html');
  return match[0];
}

const sandbox = {};
vm.runInNewContext(
  [extractFunction('ema'), extractFunction('rsi'), extractFunction('detector'),
   'globalThis.__scanner = { ema, rsi, detector };'].join('\\n'),
  sandbox
);
const { ema, rsi, detector } = sandbox.__scanner;

test('production EMA matches a hand-calculated period-2 reference', () => {
  const actual = ema([10, 20, 30], 2);
  assert.equal(actual.length, 3);
  assert.ok(Math.abs(actual[0] - 10) < 1e-12);
  assert.ok(Math.abs(actual[1] - (50 / 3)) < 1e-12);
  assert.ok(Math.abs(actual[2] - (230 / 9)) < 1e-12);
});

test('production Wilder RSI returns 100 for an uninterrupted rising series', () => {
  assert.equal(rsi(Array.from({ length: 16 }, (_, i) => 100 + i), 14), 100);
});

test('production RSI requires more than one full lookback window', () => {
  assert.equal(rsi(Array.from({ length: 14 }, (_, i) => 100 + i), 14), null);
});

test('production scanner requires at least 60 completed candles', () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    close: 100 + i, volume: 100
  }));
  assert.deepEqual(
    JSON.parse(JSON.stringify(detector(rows))),
    { bias: 'MIXED', score: 0 }
  );
});

test('production scanner excludes the newest forming candle and applies five-condition scoring', () => {
  const rows = Array.from({ length: 66 }, (_, i) => ({
    time: 1760000000 + i * 86400,
    open: 99 + i,
    high: 101 + i,
    low: 98 + i,
    close: 100 + i,
    volume: i === 64 ? 200 : 100
  }));
  // The final row is deliberately extreme and must be excluded as potentially forming.
  rows[65] = {
    time: rows[64].time + 86400,
    open: 100000, high: 100001, low: 99999, close: 100000, volume: 1
  };
  const result = detector(rows);
  assert.equal(result.bias, 'BULLISH');
  assert.equal(result.score, 4);
  assert.equal(result.last.close, rows[64].close);
  assert.equal(result.prev.close, rows[63].close);
  assert.equal(result.relativeVolume, 2);
  assert.equal(result.rsi, 100);
});

test('production scanner does not classify a short or incomplete history as directional', () => {
  const rows = Array.from({ length: 61 }, (_, i) => ({
    close: 100 + i, volume: 100
  }));
  rows[20].close = NaN;
  const result = detector(rows);
  assert.equal(result.bias, 'MIXED');
  assert.equal(result.score, 0);
});
, 'm'));
  assert.ok(match, 'Expected production function ' + name + ' in index.html');
  return match[0];
}

const sandbox = {};
vm.runInNewContext(
  [extractFunction('ema'), extractFunction('rsi'), extractFunction('detector'),
   'globalThis.__scanner = { ema, rsi, detector };'].join('\\n'),
  sandbox
);
const { ema, rsi, detector } = sandbox.__scanner;

test('production EMA matches a hand-calculated period-2 reference', () => {
  const actual = ema([10, 20, 30], 2);
  assert.equal(actual.length, 3);
  assert.ok(Math.abs(actual[0] - 10) < 1e-12);
  assert.ok(Math.abs(actual[1] - (50 / 3)) < 1e-12);
  assert.ok(Math.abs(actual[2] - (230 / 9)) < 1e-12);
});

test('production Wilder RSI returns 100 for an uninterrupted rising series', () => {
  assert.equal(rsi(Array.from({ length: 16 }, (_, i) => 100 + i), 14), 100);
});

test('production RSI requires more than one full lookback window', () => {
  assert.equal(rsi(Array.from({ length: 14 }, (_, i) => 100 + i), 14), null);
});

test('production scanner requires at least 60 completed candles', () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    close: 100 + i, volume: 100
  }));
  assert.deepEqual(
    JSON.parse(JSON.stringify(detector(rows))),
    { bias: 'MIXED', score: 0 }
  );
});

test('production scanner excludes the newest forming candle and applies five-condition scoring', () => {
  const rows = Array.from({ length: 66 }, (_, i) => ({
    time: 1760000000 + i * 86400,
    open: 99 + i,
    high: 101 + i,
    low: 98 + i,
    close: 100 + i,
    volume: i === 64 ? 200 : 100
  }));
  // The final row is deliberately extreme and must be excluded as potentially forming.
  rows[65] = {
    time: rows[64].time + 86400,
    open: 100000, high: 100001, low: 99999, close: 100000, volume: 1
  };
  const result = detector(rows);
  assert.equal(result.bias, 'BULLISH');
  assert.equal(result.score, 4);
  assert.equal(result.last.close, rows[64].close);
  assert.equal(result.prev.close, rows[63].close);
  assert.equal(result.relativeVolume, 2);
  assert.equal(result.rsi, 100);
});

test('production scanner does not classify a short or incomplete history as directional', () => {
  const rows = Array.from({ length: 61 }, (_, i) => ({
    close: 100 + i, volume: 100
  }));
  rows[20].close = NaN;
  const result = detector(rows);
  assert.equal(result.bias, 'MIXED');
  assert.equal(result.score, 0);
});
