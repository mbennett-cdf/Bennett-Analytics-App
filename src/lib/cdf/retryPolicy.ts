export type RetryPolicyDeps = {
  now: () => number;
  random: () => number;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
};

export type RetryOptions = {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
};

export const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxAttempts: 4,
  baseDelayMs: 500,
  maxDelayMs: 30_000,
};

const IMF_FIXDATE_PATTERN =
  /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/;

const MONTH_INDEX: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

interface CdfHttpError {
  status: number;
}

function isCdfHttpError(e: unknown): e is CdfHttpError {
  if (typeof e !== 'object' || e === null || !('status' in e)) return false;
  const candidate = e as { status: unknown };
  return typeof candidate.status === 'number';
}

/**
 * Returns true for 429 (rate-limit) and gateway-layer transient failures
 * (502, 503, 504). Does not include 500 — server errors can be non-transient bugs.
 */
export function isRetryableError(error: unknown): boolean {
  if (!isCdfHttpError(error)) return false;
  const { status } = error;
  return status === 429 || status === 502 || status === 503 || status === 504;
}

/**
 * Parses a Retry-After header value.
 * Supports integer seconds ("120") and HTTP-date strings ("Wed, 21 Oct 2026 07:28:00 GMT").
 * Returns undefined when the header is absent or cannot be parsed.
 */
export function parseRetryAfterMs(
  header: string | undefined,
  nowMs: number,
): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (trimmed.length === 0) return undefined;

  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1_000;
  }
  const match = IMF_FIXDATE_PATTERN.exec(trimmed);
  if (!match) return undefined;

  const [, weekday, dayText, monthText, yearText, hourText, minuteText, secondText] = match;
  const year = Number(yearText);
  const month = MONTH_INDEX[monthText];
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const timestamp = Date.UTC(year, month, day, hour, minute, second);
  const date = new Date(timestamp);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute ||
    date.getUTCSeconds() !== second ||
    date.toUTCString().slice(0, 3) !== weekday
  ) {
    return undefined;
  }

  return Math.max(0, timestamp - nowMs);
}

export function createAbortError(): Error {
  const error = new Error('The operation was aborted');
  error.name = 'AbortError';
  return error;
}

export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw createAbortError();
}

function extractRetryAfterHeader(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('headers' in error)) return undefined;

  const candidate = error as { headers: unknown };
  const { headers } = candidate;

  if (typeof headers === 'object' && headers !== null) {
    // Fetch-style Headers object
    if ('get' in headers && typeof (headers as { get: unknown }).get === 'function') {
      const val = (headers as { get: (k: string) => string | null }).get('retry-after');
      return val ?? undefined;
    }
    // Plain object (e.g. from CDF SDK or tests)
    const plain = headers as Record<string, unknown>;
    const val = plain['retry-after'] ?? plain['Retry-After'];
    return typeof val === 'string' ? val : undefined;
  }

  return undefined;
}

/**
 * Executes `fn` with bounded exponential back-off and jitter.
 * Only retries errors that pass `isRetryableError`.
 * Honors a Retry-After header when present.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions,
  deps: RetryPolicyDeps,
  signal?: AbortSignal,
): Promise<T> {
  const { maxAttempts, baseDelayMs, maxDelayMs } = options;
  const { now, random, sleep } = deps;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    throwIfAborted(signal);
    try {
      return await fn();
    } catch (error) {
      const isLastAttempt = attempt === maxAttempts - 1;
      if (!isRetryableError(error) || isLastAttempt) {
        throw error;
      }

      const retryAfterMs = parseRetryAfterMs(extractRetryAfterHeader(error), now());

      let delayMs: number;
      if (retryAfterMs !== undefined) {
        delayMs = Math.min(retryAfterMs, maxDelayMs);
      } else {
        // Exponential backoff with ±50% jitter: delay is 50–100% of the exponential cap.
        const exponential = baseDelayMs * Math.pow(2, attempt);
        delayMs = Math.min(exponential * (0.5 + random() * 0.5), maxDelayMs);
      }

      if (signal) {
        await sleep(delayMs, signal);
      } else {
        await sleep(delayMs);
      }
    }
  }

  // Never reached when maxAttempts >= 1 (the loop always throws or returns),
  // but TypeScript needs a definite return or throw here.
  throw new Error('withRetry: unreachable — maxAttempts must be >= 1');
}
