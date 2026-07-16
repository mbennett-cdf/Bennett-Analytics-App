import { describe, it, expect, vi, beforeEach } from 'vitest';

import {
  BoundedTaskRunner,
  createRetryExecutor,
  PASSTHROUGH_EXECUTOR,
  MAX_CONCURRENT_CDF_REQUESTS,
  type TaskRunner,
} from './CdfTaskRunner';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeError(status: number): Error & { status: number } {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

function makeSyncRunner(): TaskRunner {
  return { run: <T>(fn: () => Promise<T>) => fn() };
}

// ---------------------------------------------------------------------------
// BoundedTaskRunner — FIFO and concurrency
// ---------------------------------------------------------------------------

describe(BoundedTaskRunner.name, () => {
  it('runs a single task and resolves its value', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 2 });
    const result = await runner.run(() => Promise.resolve(42));
    expect(result).toBe(42);
  });

  it('propagates task rejections', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 2 });
    await expect(runner.run(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
  });

  it('runs tasks up to maxConcurrency simultaneously', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 2 });
    let concurrentPeak = 0;
    let running = 0;

    const task = () =>
      new Promise<void>((resolve) => {
        running++;
        concurrentPeak = Math.max(concurrentPeak, running);
        // Resolve after a microtask so all concurrent tasks start before any completes
        Promise.resolve().then(() => {
          running--;
          resolve();
        });
      });

    await Promise.all([runner.run(task), runner.run(task), runner.run(task)]);
    expect(concurrentPeak).toBe(2); // never exceeds maxConcurrency
  });

  it('processes queued tasks in FIFO order', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 1 });
    const order: number[] = [];

    // Block the slot
    let unblock: () => void = () => {};
    const blocker = new Promise<void>((resolve) => {
      unblock = resolve;
    });

    const slotHolder = runner.run(() => blocker);

    // These arrive while the slot is held
    const second = runner.run(() => { order.push(2); return Promise.resolve(); });
    const third = runner.run(() => { order.push(3); return Promise.resolve(); });
    const fourth = runner.run(() => { order.push(4); return Promise.resolve(); });

    unblock();
    await Promise.all([slotHolder, second, third, fourth]);

    expect(order).toEqual([2, 3, 4]);
  });

  it('drains the queue after a task failure', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 1 });
    const executed: number[] = [];

    // First task fails
    const first = runner.run(() => Promise.reject(new Error('fail')));
    // Second task should still run
    const second = runner.run(() => { executed.push(2); return Promise.resolve(); });

    await expect(first).rejects.toThrow('fail');
    await second;

    expect(executed).toEqual([2]);
  });

  it('releases its slot and drains after a task throws synchronously', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 1 });
    const executed: number[] = [];

    const first = runner.run(() => {
      throw new Error('synchronous failure');
    });
    const second = runner.run(() => {
      executed.push(2);
      return Promise.resolve();
    });

    await expect(first).rejects.toThrow('synchronous failure');
    await second;

    expect(executed).toEqual([2]);
  });

  it('removes an aborted queued task without consuming a slot', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 1 });
    let releaseFirst: () => void = () => {};
    const first = runner.run(() => new Promise<void>((resolve) => {
      releaseFirst = resolve;
    }));
    const controller = new AbortController();
    const queued = runner.run(() => Promise.resolve('never'), controller.signal);

    controller.abort();
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' });
    releaseFirst();
    await first;
  });

  it('rejects an already-aborted task before enqueueing at max concurrency', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 1 });
    let releaseFirst: () => void = () => {};
    const first = runner.run(() => new Promise<void>((resolve) => {
      releaseFirst = resolve;
    }));
    const controller = new AbortController();
    controller.abort();
    const task = vi.fn(() => Promise.resolve('never'));

    await expect(runner.run(task, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(task).not.toHaveBeenCalled();
    releaseFirst();
    await first;
  });

  it('does not invoke an admitted task aborted before its microtask runs', async () => {
    const runner = new BoundedTaskRunner({ maxConcurrency: 1 });
    const controller = new AbortController();
    const task = vi.fn(() => Promise.resolve('never'));

    const abortedTask = runner.run(task, controller.signal);
    const nextTask = runner.run(() => Promise.resolve('next'));
    controller.abort();

    await expect(abortedTask).rejects.toMatchObject({ name: 'AbortError' });
    await expect(nextTask).resolves.toBe('next');
    expect(task).not.toHaveBeenCalled();
  });

  it('exported MAX_CONCURRENT_CDF_REQUESTS is >= 1', () => {
    expect(MAX_CONCURRENT_CDF_REQUESTS).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// createRetryExecutor
// ---------------------------------------------------------------------------

describe('createRetryExecutor', () => {
  let mockSleep: (ms: number) => Promise<void>;

  beforeEach(() => {
    mockSleep = vi.fn<(ms: number) => Promise<void>>().mockResolvedValue(undefined);
  });

  it('passes through a successful call without sleeping', async () => {
    const executor = createRetryExecutor({
      runner: makeSyncRunner(),
      policyDeps: { sleep: mockSleep, now: () => 0, random: () => 0.5 },
    });
    const fn = vi.fn().mockResolvedValue('hello');

    const result = await executor.execute(fn);

    expect(result).toBe('hello');
    expect(fn).toHaveBeenCalledOnce();
    expect(mockSleep).not.toHaveBeenCalled();
  });

  it('retries on a 429 error and returns success on the second attempt', async () => {
    const executor = createRetryExecutor({
      runner: makeSyncRunner(),
      policyDeps: { sleep: mockSleep, now: () => 0, random: () => 0.5 },
    });
    const fn = vi
      .fn()
      .mockRejectedValueOnce(makeError(429))
      .mockResolvedValue('retried-ok');

    const result = await executor.execute(fn);

    expect(result).toBe('retried-ok');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(mockSleep).toHaveBeenCalledOnce();
  });

  it('exhausts attempts and propagates the final 429 error', async () => {
    const executor = createRetryExecutor({
      runner: makeSyncRunner(),
      retryOptions: { maxAttempts: 2, baseDelayMs: 50, maxDelayMs: 10_000 },
      policyDeps: { sleep: mockSleep, now: () => 0, random: () => 0.5 },
    });
    const fn = vi.fn().mockRejectedValue(makeError(429));

    await expect(executor.execute(fn)).rejects.toMatchObject({ status: 429 });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(mockSleep).toHaveBeenCalledOnce();
  });

  it('does not retry non-retryable errors', async () => {
    const executor = createRetryExecutor({
      runner: makeSyncRunner(),
      policyDeps: { sleep: mockSleep, now: () => 0, random: () => 0.5 },
    });
    const fn = vi.fn().mockRejectedValue(makeError(400));

    await expect(executor.execute(fn)).rejects.toMatchObject({ status: 400 });
    expect(fn).toHaveBeenCalledOnce();
    expect(mockSleep).not.toHaveBeenCalled();
  });

  it('honors a Retry-After header for the sleep duration', async () => {
    const executor = createRetryExecutor({
      runner: makeSyncRunner(),
      policyDeps: { sleep: mockSleep, now: () => 0, random: () => 0.5 },
    });
    const errWithHeader = Object.assign(makeError(429), {
      headers: { 'retry-after': '15' },
    });
    const fn = vi
      .fn()
      .mockRejectedValueOnce(errWithHeader)
      .mockResolvedValue('ok');

    await executor.execute(fn);

    expect(mockSleep).toHaveBeenCalledWith(15_000);
  });

  it('does not schedule another attempt after its retry delay is aborted', async () => {
    const controller = new AbortController();
    const sleep = vi.fn((_ms: number, signal?: AbortSignal) => new Promise<void>((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
    }));
    const executor = createRetryExecutor({
      runner: makeSyncRunner(),
      policyDeps: { sleep, now: () => 0, random: () => 0.5 },
    });
    const fn = vi.fn().mockRejectedValue(makeError(429));

    const result = executor.execute(fn, controller.signal);
    await Promise.resolve();
    controller.abort();

    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(fn).toHaveBeenCalledOnce();
  });

  it('schedules each retry through the runner', async () => {
    let runCallCount = 0;
    const runner: TaskRunner = {
      run<T>(task: () => Promise<T>): Promise<T> {
        runCallCount++;
        return task();
      },
    };

    const executor = createRetryExecutor({
      runner,
      retryOptions: { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 1_000 },
      policyDeps: { sleep: mockSleep, now: () => 0, random: () => 0.5 },
    });

    const fn = vi
      .fn()
      .mockRejectedValueOnce(makeError(503))
      .mockRejectedValueOnce(makeError(503))
      .mockResolvedValue('done');

    await executor.execute(fn);

    // 3 attempts → 3 runner.run calls
    expect(runCallCount).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// PASSTHROUGH_EXECUTOR
// ---------------------------------------------------------------------------

describe('PASSTHROUGH_EXECUTOR', () => {
  it('calls fn directly and resolves its value', async () => {
    const result = await PASSTHROUGH_EXECUTOR.execute(() => Promise.resolve('pass'));
    expect(result).toBe('pass');
  });

  it('propagates rejections without retry', async () => {
    await expect(
      PASSTHROUGH_EXECUTOR.execute(() => Promise.reject(makeError(429))),
    ).rejects.toMatchObject({ status: 429 });
  });
});
