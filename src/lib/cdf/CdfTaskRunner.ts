import {
  createAbortError,
  withRetry,
  DEFAULT_RETRY_OPTIONS,
  type RetryOptions,
  type RetryPolicyDeps,
} from './retryPolicy';

// ---------------------------------------------------------------------------
// Public interfaces
// ---------------------------------------------------------------------------

/** Schedules a single async task for execution. */
export interface TaskRunner {
  run<T>(task: (signal?: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T>;
}

/** Wraps a single async call with retry logic and concurrency control. */
export interface RetryExecutor {
  execute<T>(fn: (signal?: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T>;
}

// ---------------------------------------------------------------------------
// BoundedTaskRunner
// ---------------------------------------------------------------------------

export interface TaskRunnerOptions {
  maxConcurrency: number;
}

interface QueuedTask {
  execute: () => void;
  signal: AbortSignal | undefined;
}

/**
 * FIFO bounded-concurrency task runner.
 *
 * Queued tasks run as soon as a concurrency slot is free.
 * A slot is released on both success and failure so the queue always drains.
 *
 * ⚠️ Avoid scheduling an outer task that blocks on inner tasks submitted to the
 * same runner — that creates a deadlock if the queue is full.
 * Always schedule individual request calls, not whole pagination loops.
 */
export class BoundedTaskRunner implements TaskRunner {
  private readonly maxConcurrency: number;
  private running = 0;
  private readonly queue: QueuedTask[] = [];

  constructor(options: TaskRunnerOptions) {
    this.maxConcurrency = options.maxConcurrency;
  }

  run<T>(task: (signal?: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted) {
        reject(createAbortError());
        return;
      }

      let removeAbortListener: (() => void) | undefined;

      const finish = (): void => {
        this.running--;
        removeAbortListener?.();
        this.drain();
      };

      const execute = () => {
        if (signal?.aborted) {
          removeAbortListener?.();
          reject(createAbortError());
          this.drain();
          return;
        }
        this.running++;
        Promise.resolve().then(() => {
          if (signal?.aborted) throw createAbortError();
          return task(signal);
        }).then(
          (result) => {
            finish();
            resolve(result);
          },
          (err: unknown) => {
            finish();
            reject(err);
          },
        );
      };

      if (this.running < this.maxConcurrency) {
        execute();
      } else {
        const taskToQueue: QueuedTask = { execute, signal };
        this.queue.push(taskToQueue);
        const onAbort = (): void => {
          const queuedIndex = this.queue.indexOf(taskToQueue);
          if (queuedIndex >= 0) {
            this.queue.splice(queuedIndex, 1);
            reject(createAbortError());
          }
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        removeAbortListener = () => signal?.removeEventListener('abort', onAbort);
      }
    });
  }

  private drain(): void {
    while (this.running < this.maxConcurrency) {
      const next = this.queue.shift();
      if (!next) return;
      if (next.signal?.aborted) {
        next.execute();
        continue;
      }
      next.execute();
    }
  }
}

// ---------------------------------------------------------------------------
// RetryExecutor factory
// ---------------------------------------------------------------------------

export interface RetryExecutorOptions {
  runner: TaskRunner;
  retryOptions?: Partial<RetryOptions>;
  policyDeps?: Partial<RetryPolicyDeps>;
}

const DEFAULT_POLICY_DEPS: RetryPolicyDeps = {
  now: () => Date.now(),
  random: () => Math.random(),
  sleep: (ms, signal) => new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    const complete = (): void => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    const onAbort = (): void => {
      clearTimeout(timeout);
      reject(createAbortError());
    };
    const timeout = setTimeout(complete, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  }),
};

/**
 * Creates a RetryExecutor that:
 *  1. Wraps each call with the retry policy (exponential back-off + Retry-After).
 *  2. Schedules each individual attempt through the given runner.
 *
 * Each retry attempt re-enters the runner queue so a held slot never blocks
 * subsequent attempts in the same pagination loop.
 */
export function createRetryExecutor(options: RetryExecutorOptions): RetryExecutor {
  const { runner, retryOptions, policyDeps } = options;
  const resolvedRetryOptions = { ...DEFAULT_RETRY_OPTIONS, ...retryOptions };
  const resolvedPolicyDeps = { ...DEFAULT_POLICY_DEPS, ...policyDeps };

  return {
    execute<T>(fn: (signal?: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
      if (signal?.aborted) return Promise.reject(createAbortError());
      return withRetry(
        () => runner.run(fn, signal),
        resolvedRetryOptions,
        resolvedPolicyDeps,
        signal,
      );
    },
  };
}

// ---------------------------------------------------------------------------
// Passthrough executor (no queuing, no retry) — for tests and simple callers
// ---------------------------------------------------------------------------

export const PASSTHROUGH_EXECUTOR: RetryExecutor = {
  execute<T>(fn: (signal?: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(createAbortError());
    return fn(signal);
  },
};

// ---------------------------------------------------------------------------
// Global singleton (max 10 concurrent CDF requests)
// ---------------------------------------------------------------------------

/**
 * Safe documented limit — CDF recommends ≤ 10 concurrent requests per client
 * to avoid hitting per-project rate limits in production clusters.
 */
export const MAX_CONCURRENT_CDF_REQUESTS = 10;

const _globalRunner = new BoundedTaskRunner({ maxConcurrency: MAX_CONCURRENT_CDF_REQUESTS });

/**
 * Application-wide CDF executor with bounded concurrency and retry.
 * Use this as the default in service constructors and hooks.
 * Always inject a custom executor in tests to stay deterministic.
 */
export const globalCdfRetryExecutor: RetryExecutor = createRetryExecutor({
  runner: _globalRunner,
});
