'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter } = require('../lib/rate-limit');

test('allows the configured request count and blocks the next request', () => {
  const limiter = createRateLimiter({ limit: 2, now: () => 1000 });
  assert.equal(limiter('client-a'), true);
  assert.equal(limiter('client-a'), true);
  assert.equal(limiter('client-a'), false);
});

test('starts a new window after expiry', () => {
  let time = 1000;
  const limiter = createRateLimiter({ limit: 1, windowMs: 100, now: () => time });
  assert.equal(limiter('client-a'), true);
  assert.equal(limiter('client-a'), false);
  time = 1100;
  assert.equal(limiter('client-a'), true);
});

test('bounds distinct client entries by evicting the oldest key', () => {
  let time = 1000;
  const limiter = createRateLimiter({
    limit: 1, maxEntries: 2, cleanupEvery: 1000, now: () => time
  });
  assert.equal(limiter('client-a'), true);
  time += 1;
  assert.equal(limiter('client-b'), true);
  time += 1;
  assert.equal(limiter('client-c'), true);
  // client-a was evicted to keep the map at its configured capacity.
  assert.equal(limiter('client-a'), true);
});

test('periodically removes expired entries', () => {
  let time = 1000;
  const limiter = createRateLimiter({
    limit: 1, windowMs: 50, maxEntries: 2, cleanupEvery: 2, now: () => time
  });
  assert.equal(limiter('client-a'), true);
  time = 1050;
  assert.equal(limiter('client-b'), true);
  // Cleanup on the second call removed the expired client-a entry.
  assert.equal(limiter('client-a'), true);
});

test('rejects invalid limiter configuration', () => {
  assert.throws(() => createRateLimiter({ maxEntries: 0 }), /Invalid rate-limiter configuration/);
});
