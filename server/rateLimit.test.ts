import test from 'node:test';
import assert from 'node:assert/strict';
import { createSlidingWindowRateLimiter } from './rateLimit.ts';

test('sliding window rate limiter enforces maxRequests and recovers after window elapses', () => {
  const limiter = createSlidingWindowRateLimiter({ windowMs: 10_000, maxRequests: 2 });
  assert.equal(limiter.check('user:1', 1000).allowed, true);
  assert.equal(limiter.check('user:1', 2000).remaining, 0);

  const blocked = limiter.check('user:1', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);

  // Separate key is independent
  assert.equal(limiter.check('user:2', 3000).allowed, true);

  // After 10s window elapses past first hit (1000 + 10000 = 11000)
  assert.equal(limiter.check('user:1', 11_500).allowed, true);
});

test('sliding window rate limiter keeps bucket count bounded', () => {
  const limiter = createSlidingWindowRateLimiter({ windowMs: 10_000, maxRequests: 5, maxKeys: 50 });
  for (let i = 0; i < 80; i++) {
    limiter.check(`ip:${i}`, 1000 + i);
  }
  assert.ok(limiter.size() <= 51);
});
