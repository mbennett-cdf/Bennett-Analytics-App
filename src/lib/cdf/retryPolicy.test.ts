import { describe, it, expect, vi, beforeEach } from 'vitest';

import {
  isRetryableError,
  parseRetryAfterMs,
  withRetry,
  DEFAULT_RETRY_OPTIONS,
  type RetryPolicyDeps,
} from './retryPolicy';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeError(status: number, retryAfter?: string): Error & { status: number; headers?: Record<string, string> } {
  const err = Object.assign(new Error(`HTTP ${status}`), { status });
  if (retryAfter !== undefined) {
    Object.assign(err, { headers: { 'retry-after': retryAfter } });
  }
  return err;
}

function makeDeps(overrides: Partial<RetryPolicyDeps> = {}): RetryPolicyDeps {
  return {
    now: vi.fn(() => 1_000_000),
    random: vi.fn(() => 0.5), // jitter factor = 0.75
    sleep: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// isRetryableError
// ---------------------------------------------------------------------------

describe('isRetryableError', () => {
  it('returns true for 429', () => {
    expect(isRetryableError(makeError(429))).toBe(true);
  });

  it.each([502, 503, 504])('returns true for %i', (status) => {
    expect(isRetryableError(makeError(status))).toBe(true);
  });

  it('returns false for 400', () => {
    expect(isRetryableError(makeError(400))).toBe(false);
  });

  it('returns false for 401', () => {
    expect(isRetryableError(makeError(401))).toBe(false);
  });

  it('returns false for 404', () => {
    expect(isRetryableError(makeError(404))).toBe(false);
  });

  it('returns false for 500', () => {
    expect(isRetryableError(makeError(500))).toBe(false);
  });

  it('returns false for a plain Error with no status', () => {
    expect(isRetryableError(new Error('network failure'))).toBe(false);
  });

  it('returns false for a string', () => {
    expect(isRetryableError('oops')).toBe(false);
  });

  it('returns false for null', () => {
    expect(isRetryableError(null)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// parseRetryAfterMs
// ---------------------------------------------------------------------------

describe('parseRetryAfterMs', () => {
  it('converts integer-seconds header to milliseconds', () => {
    expect(parseRetryAfterMs('60', 0)).toBe(60_000);
  });

  it('converts zero-seconds header to 0 ms', () => {
    expect(parseRetryAfterMs('0', 0)).toBe(0);
  });

  it('converts an HTTP-date header relative to nowMs', () => {
    const futureMs = 1_700_000_000_000 + 90_000;
    const header = new Date(futureMs).toUTCString();
    const result = parseRetryAfterMs(header, 1_700_000_000_000);
    expect(result).toBe(90_000);
  });

  it('accepts a valid IMF-fixdate', () => {
    expect(parseRetryAfterMs('Sun, 06 Nov 1994 08:49:37 GMT', 0)).toBe(784_111_777_000);
  });

  it.each([
    'Sun Nov 06 1994 08:49:37 GMT',
    'Sunday, 06-Nov-94 08:49:37 GMT',
    'Sun, 6 Nov 1994 08:49:37 GMT',
    'Sun, 06 Nov 1994 08:49:37 UTC',
    'Mon, 06 Nov 1994 08:49:37 GMT',
    'Sun, 31 Nov 1994 08:49:37 GMT',
    'Sun, 06 Nov 1994 24:49:37 GMT',
  ])('rejects non-IMF-fixdate HTTP-date %s', (header) => {
    expect(parseRetryAfterMs(header, 0)).toBeUndefined();
  });

  it('clamps negative HTTP-date results to 0', () => {
    const pastMs = 1_700_000_000_000 - 5_000;
    const header = new Date(pastMs).toUTCString();
    expect(parseRetryAfterMs(header, 1_700_000_000_000)).toBe(0);
  });

  it('returns undefined for an empty string', () => {
    expect(parseRetryAfterMs('', 0)).toBeUndefined();
  });

  it('returns undefined for whitespace-only values', () => {
    expect(parseRetryAfterMs('   ', 0)).toBeUndefined();
  });

  it('returns undefined for undefined', () => {
    expect(parseRetryAfterMs(undefined, 0)).toBeUndefined();
  });

  it('returns undefined for an unparseable string', () => {
    expect(parseRetryAfterMs('not-a-date-or-number', 0)).toBeUndefined();
  });

  it.each(['1.5', '-1', '+1', '1e3'])('rejects non-integer delay-seconds %s', (header) => {
    expect(parseRetryAfterMs(header, 0)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// withRetry
// ---------------------------------------------------------------------------

describe('withRetry', () => {
  let deps: RetryPolicyDeps;

  beforeEach(() => {
    deps = makeDeps();
  });

  it('returns the result immediately on first-attempt success', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    const result = await withRetry(fn, DEFAULT_RETRY_OPTIONS, deps);
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledOnce();
    expect(deps.sleep).not.toHaveBeenCalled();
  });

  it('retries on 429 and returns the successful result', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(makeError(429))
      .mockResolvedValue('success-after-retry');

    const result = await withRetry(fn, DEFAULT_RETRY_OPTIONS, deps);

    expect(result).toBe('success-after-retry');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(deps.sleep).toHaveBeenCalledOnce();
  });

  it('propagates non-retryable errors without sleeping', async () => {
    const fn = vi.fn().mockRejectedValue(makeError(400));

    await expect(withRetry(fn, DEFAULT_RETRY_OPTIONS, deps)).rejects.toMatchObject({ status: 400 });
    expect(fn).toHaveBeenCalledOnce();
    expect(deps.sleep).not.toHaveBeenCalled();
  });

  it('propagates a plain Error without sleeping', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('network failure'));

    await expect(withRetry(fn, DEFAULT_RETRY_OPTIONS, deps)).rejects.toThrow('network failure');
    expect(fn).toHaveBeenCalledOnce();
    expect(deps.sleep).not.toHaveBeenCalled();
  });

  it('exhausts maxAttempts and propagates the final error', async () => {
    const fn = vi.fn().mockRejectedValue(makeError(429));

    await expect(
      withRetry(fn, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10_000 }, deps),
    ).rejects.toMatchObject({ status: 429 });

    expect(fn).toHaveBeenCalledTimes(3);
    expect(deps.sleep).toHaveBeenCalledTimes(2); // sleeps between attempts, not after last
  });

  it('computes backoff using exponential + jitter when no Retry-After header', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(makeError(503))
      .mockResolvedValue('ok');
    const mockRandom = vi.fn(() => 1.0); // jitter factor = 1.0

    await withRetry(fn, { maxAttempts: 2, baseDelayMs: 200, maxDelayMs: 30_000 }, {
      ...deps,
      random: mockRandom,
    });

    // attempt 0: 200 * 2^0 * (0.5 + 1.0 * 0.5) = 200 * 1 * 1.0 = 200
    expect(deps.sleep).toHaveBeenCalledWith(200);
  });

  it('caps the computed delay at maxDelayMs', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(makeError(429))
      .mockResolvedValue('ok');

    await withRetry(fn, { maxAttempts: 2, baseDelayMs: 100_000, maxDelayMs: 500 }, {
      ...deps,
      random: vi.fn(() => 1.0),
    });

    expect(deps.sleep).toHaveBeenCalledWith(500);
  });

  it('uses the Retry-After header (integer seconds) instead of backoff', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(makeError(429, '30'))
      .mockResolvedValue('ok');

    await withRetry(fn, DEFAULT_RETRY_OPTIONS, deps);

    // 30 seconds × 1000 = 30_000 ms (within maxDelayMs)
    expect(deps.sleep).toHaveBeenCalledWith(30_000);
    expect(deps.random).not.toHaveBeenCalled();
  });

  it('uses the Retry-After header (HTTP date) instead of backoff', async () => {
    const nowMs = 1_700_000_000_000;
    const futureMs = nowMs + 20_000; // 20 s — within DEFAULT_RETRY_OPTIONS.maxDelayMs (30 s)
    const header = new Date(futureMs).toUTCString();

    const fn = vi
      .fn()
      .mockRejectedValueOnce(makeError(429, header))
      .mockResolvedValue('ok');

    await withRetry(fn, DEFAULT_RETRY_OPTIONS, { ...deps, now: () => nowMs });

    expect(deps.sleep).toHaveBeenCalledWith(20_000);
  });

  it('caps Retry-After-derived delay at maxDelayMs', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(makeError(429, '99999'))
      .mockResolvedValue('ok');

    await withRetry(fn, { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 1_000 }, deps);

    expect(deps.sleep).toHaveBeenCalledWith(1_000);
  });

  it('uses Fetch-style Headers.get() for Retry-After', async () => {
    const headers = { get: vi.fn((key: string) => (key === 'retry-after' ? '10' : null)) };
    const err = Object.assign(new Error('rate limited'), { status: 429, headers });

    const fn = vi
      .fn()
      .mockRejectedValueOnce(err)
      .mockResolvedValue('ok');

    await withRetry(fn, DEFAULT_RETRY_OPTIONS, deps);

    expect(deps.sleep).toHaveBeenCalledWith(10_000);
  });

  it('retries on 502, 503, and 504', async () => {
    for (const status of [502, 503, 504] as const) {
      const fn = vi
        .fn()
        .mockRejectedValueOnce(makeError(status))
        .mockResolvedValue('ok');

      await expect(withRetry(fn, DEFAULT_RETRY_OPTIONS, makeDeps())).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    }
  });
});
