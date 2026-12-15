'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');

function extractFunction(name) {
  const sourceLine = html.split(/\r?\n/).find(line => line.startsWith('function ' + name + '('));
  assert.ok(sourceLine, 'Expected production function ' + name + ' in index.html');
  return sourceLine;
}

const sandbox = {};
vm.runInNewContext(
  [
    extractFunction('ema'),
    extractFunction('macd'),
    extractFunction('rsi'),
    extractFunction('detector'),
    'globalThis.__scanner = { ema, macd, rsi, detector };'
  ].join('\n'),
  sandbox
);
const { ema, macd, rsi, detector } = sandbox.__scanner;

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
  const rows = Array.from({ length: 60 }, (_, i) => ({ close: 100 + i, volume: 100 }));
  assert.deepEqual(JSON.parse(JSON.stringify(detector(rows))), { bias: 'MIXED', score: 0 });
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
  rows[65] = {
    time: rows[64].time + 86400,
    open: 100000,
    high: 100001,
    low: 99999,
    close: 100000,
    volume: 1
  };
  const result = detector(rows);
  assert.equal(result.bias, 'BULLISH');
  assert.equal(result.score, 4);
  assert.equal(result.last.close, rows[64].close);
  assert.equal(result.prev.close, rows[63].close);
  assert.equal(result.relativeVolume, 2);
  assert.equal(result.rsi, 100);
});

test('production scanner does not classify incomplete history as directional', () => {
  const rows = Array.from({ length: 61 }, (_, i) => ({ close: 100 + i, volume: 100 }));
  rows[20].close = NaN;
  const result = detector(rows);
  assert.equal(result.bias, 'MIXED');
  assert.equal(result.score, 0);
});

test('production Wilder RSI returns neutral 50 for a flat series', () => {
  assert.equal(rsi(Array.from({ length: 30 }, () => 100), 14), 50);
});

test('production Wilder RSI returns 0 for an uninterrupted falling series', () => {
  assert.equal(rsi(Array.from({ length: 30 }, (_, i) => 130 - i), 14), 0);
});

test('production MACD histogram matches a deterministic 12/26/9 reference', () => {
  const closes = Array.from({ length: 80 }, (_, i) => 100 + 0.2 * i + Math.sin(i * 0.7) * 3);
  const result = macd(closes);
  assert.equal(result.line.length, closes.length);
  assert.equal(result.signal.length, closes.length);
  assert.equal(result.histogram.length, closes.length);
  assert.ok(Math.abs(result.line.at(-1) - 1.0729881608190226) < 1e-12);
  assert.ok(Math.abs(result.signal.at(-1) - 1.3816002150589988) < 1e-12);
  assert.ok(Math.abs(result.histogram.at(-1) - (-0.3086120542399762)) < 1e-12);
});

test('production MACD histogram is zero for the initial seeded sample', () => {
  assert.equal(macd([100]).histogram[0], 0);
});

test('scanner relative volume uses the prior 20 completed candles and includes the 1.05 threshold', () => {
  const rows = Array.from({ length: 66 }, (_, i) => ({
    time: 1760000000 + i * 86400,
    open: 99 + i, high: 101 + i, low: 98 + i,
    close: 100 + i, volume: i === 64 ? 105 : 100
  }));
  rows[65] = { time: rows[64].time + 86400, open: 1, high: 2, low: 0.5, close: 1, volume: 1 };
  const result = detector(rows);
  assert.ok(Math.abs(result.relativeVolume - 1.05) < 1e-12);
});

test('scanner does not invent relative volume when the prior 20-candle baseline is zero', () => {
  const rows = Array.from({ length: 66 }, (_, i) => ({
    time: 1760000000 + i * 86400,
    open: 99 + i, high: 101 + i, low: 98 + i,
    close: 100 + i, volume: i === 64 ? 100 : (i >= 44 && i <= 63 ? 0 : 100)
  }));
  rows[65] = { time: rows[64].time + 86400, open: 1, high: 2, low: 0.5, close: 1, volume: 1 };
  const result = detector(rows);
  assert.equal(result.relativeVolume, null);
  assert.equal(result.bias, 'MIXED');
});

test('production EMA20/EMA50 alignment is bullish on a rising series and bearish on a falling series', () => {
  const rising = Array.from({ length: 100 }, (_, i) => 100 + i);
  const falling = Array.from({ length: 100 }, (_, i) => 200 - i);
  assert.ok(ema(rising, 20).at(-1) > ema(rising, 50).at(-1));
  assert.ok(ema(falling, 20).at(-1) < ema(falling, 50).at(-1));
});

test('production Wilder RSI preserves the documented lower and upper scanner-band boundaries', () => {
  const seriesFor = (gainTotal, lossTotal) => {
    const values = [100];
    for (let i = 0; i < 13; i++) values.push(values.at(-1) + gainTotal / 13);
    values.push(values.at(-1) - lossTotal);
    return values;
  };
  assert.ok(Math.abs(rsi(seriesFor(13, 12), 14) - 52) < 1e-10);
  assert.ok(Math.abs(rsi(seriesFor(17, 8), 14) - 68) < 1e-10);
});
