'use strict';

function createRateLimiter(options = {}) {
  const limit = options.limit ?? 100;
  const windowMs = options.windowMs ?? 60000;
  const maxEntries = options.maxEntries ?? 10000;
  const cleanupEvery = options.cleanupEvery ?? 256;
  const now = options.now || Date.now;
  const counts = new Map();
  let calls = 0;

  if (!Number.isInteger(limit) || limit < 1 ||
      !Number.isFinite(windowMs) || windowMs < 1 ||
      !Number.isInteger(maxEntries) || maxEntries < 1 ||
      !Number.isInteger(cleanupEvery) || cleanupEvery < 1) {
    throw new TypeError('Invalid rate-limiter configuration.');
  }

  return function rateLimit(key) {
    const current = now();
    calls += 1;

    if (calls % cleanupEvery === 0) {
      for (const [entryKey, entry] of counts) {
        if (current - entry.start >= windowMs) counts.delete(entryKey);
      }
    }

    const row = counts.get(key);
    if (!row || current - row.start >= windowMs) {
      if (!row && counts.size >= maxEntries) {
        const oldestKey = counts.keys().next().value;
        if (oldestKey !== undefined) counts.delete(oldestKey);
      }
      counts.set(key, { start: current, count: 1 });
      return true;
    }

    row.count += 1;
    return row.count <= limit;
  };
}

module.exports = { createRateLimiter };
