import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { computeBaseWidth, useViewport } from './useViewport';

function makeResizeObserverEntry(target: Element, size: { width: number; height: number }): ResizeObserverEntry {
  return {
    target,
    contentRect: new DOMRect(0, 0, size.width, size.height),
    borderBoxSize: [],
    contentBoxSize: [],
    devicePixelContentBoxSize: [],
  };
}

class FakeResizeObserver {
  callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  observe(target: Element) {
    this.callback([makeResizeObserverEntry(target, { width: 400, height: 300 })], this);
  }
  unobserve() {}
  disconnect() {}
}

function makeCtrlWheelEvent(init: {
  deltaY: number;
  clientX: number;
  clientY: number;
  preventDefault?: () => void;
}): WheelEvent {
  const event = new WheelEvent('wheel', init);
  Object.defineProperties(event, {
    ctrlKey: { value: true },
    metaKey: { value: false },
    preventDefault: { value: init.preventDefault ?? vi.fn() },
  });
  return event;
}

describe('computeBaseWidth', () => {
  it('returns explicit width when fitMode is unset or container is empty', () => {
    expect(computeBaseWidth(undefined, 240, { width: 0, height: 0 }, null)).toBe(240);
    expect(computeBaseWidth('width', 240, { width: 0, height: 0 }, null)).toBe(240);
  });

  it('fits width to container', () => {
    expect(computeBaseWidth('width', 240, { width: 500, height: 300 }, null)).toBe(500);
  });

  it('fits page using the limiting dimension', () => {
    expect(
      computeBaseWidth('page', undefined, { width: 800, height: 400 }, { width: 200, height: 400 })
    ).toBe(200);
    expect(
      computeBaseWidth('page', undefined, { width: 200, height: 400 }, { width: 400, height: 200 })
    ).toBe(200);
  });
});

describe('useViewport', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('exposes uncontrolled zoom/pan defaults and clamps zoom', () => {
    const onZoomChange = vi.fn();
    const { result } = renderHook(() =>
      useViewport({ minZoom: 0.5, maxZoom: 2, onZoomChange })
    );

    expect(result.current.currentZoom).toBe(1);
    expect(result.current.effectivePan).toEqual({ x: 0, y: 0 });
    expect(result.current.cursor).toBe('default');

    act(() => result.current.handleZoomChange(10));
    expect(result.current.currentZoom).toBe(2);
    expect(onZoomChange).toHaveBeenCalledWith(2);

    act(() => result.current.handleZoomChange(0.1));
    expect(result.current.currentZoom).toBe(0.5);
  });

  it('clears effective pan when zoom is at or below 1', () => {
    const { result } = renderHook(() => useViewport({}));

    act(() => {
      result.current.handleZoomChange(2);
      result.current.handlePanChange({ x: 12, y: 8 });
    });
    expect(result.current.effectivePan).toEqual({ x: 12, y: 8 });
    expect(result.current.cursor).toBe('grab');

    act(() => result.current.handleZoomChange(1));
    expect(result.current.effectivePan).toEqual({ x: 0, y: 0 });
  });

  it('attaches wheel zoom handler via viewportRef', () => {
    const { result } = renderHook(() => useViewport({}));
    const node = document.createElement('div');
    Object.defineProperty(node, 'clientWidth', { value: 400 });
    Object.defineProperty(node, 'clientHeight', { value: 300 });
    node.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, x: 0, y: 0, toJSON: () => ({}) });

    const listeners = new Map<string, EventListener>();
    node.addEventListener = vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
      if (typeof listener === 'function') listeners.set(type, listener);
    }) as typeof node.addEventListener;

    act(() => {
      result.current.viewportRef(node);
    });

    expect(result.current.containerDims).toEqual({ width: 400, height: 300 });

    act(() => {
      listeners.get('wheel')?.(
        makeCtrlWheelEvent({
          deltaY: -10,
          clientX: 100,
          clientY: 100,
          preventDefault: vi.fn(),
        })
      );
    });
    expect(result.current.currentZoom).toBeGreaterThan(1);
  });

  it('starts middle-click drag pan when zoomed in', () => {
    const { result } = renderHook(() => useViewport({ zoom: 2 }));

    act(() => {
      result.current.handleMouseDown({
        button: 1,
        clientX: 10,
        clientY: 20,
        preventDefault: vi.fn(),
      } as unknown as Parameters<typeof result.current.handleMouseDown>[0]);
    });
    expect(result.current.cursor).toBe('grabbing');

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 30, clientY: 50 }));
    });
    expect(result.current.effectivePan).toEqual({ x: 20, y: 30 });

    act(() => {
      window.dispatchEvent(new MouseEvent('mouseup'));
    });
    expect(result.current.cursor).toBe('grab');
  });
});
