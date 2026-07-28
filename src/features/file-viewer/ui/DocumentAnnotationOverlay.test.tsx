import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { DocumentAnnotation } from '../types';

import {
  DocumentAnnotationOverlay,
  getAllAnnotationColors,
  getAnnotationColor,
} from './DocumentAnnotationOverlay';

const ANN: DocumentAnnotation = {
  id: 'a1',
  x: 0.1,
  y: 0.2,
  width: 0.2,
  height: 0.1,
  page: 1,
  resourceType: 'asset',
  text: 'PUMP-101',
  annotationType: 'diagrams.AssetLink',
  linkedResource: { space: 's', externalId: 'PUMP-101' },
};

describe('DocumentAnnotationOverlay', () => {
  it('returns null for empty annotations or zero container size', () => {
    const { container: empty } = render(
      <DocumentAnnotationOverlay annotations={[]} containerWidth={100} containerHeight={100} />
    );
    expect(empty.firstChild).toBeNull();

    const { container: zero } = render(
      <DocumentAnnotationOverlay annotations={[ANN]} containerWidth={0} containerHeight={100} />
    );
    expect(zero.firstChild).toBeNull();
  });

  it('renders rectangles and fires click/hover handlers', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const onHover = vi.fn();

    render(
      <DocumentAnnotationOverlay
        annotations={[ANN]}
        containerWidth={1000}
        containerHeight={500}
        onAnnotationClick={onClick}
        onAnnotationHover={onHover}
      />
    );

    const rect = document.querySelector('rect');
    expect(rect).toBeTruthy();
    expect(rect).toHaveAttribute('x', '100');
    expect(rect).toHaveAttribute('y', '100');

    await user.hover(rect!);
    expect(onHover).toHaveBeenCalledWith(ANN);

    await user.click(rect!);
    expect(onClick).toHaveBeenCalledWith(ANN);

    await user.unhover(rect!);
    expect(onHover).toHaveBeenCalledWith(null);
  });

  it('transforms coordinates for rotated pages', () => {
    const { rerender } = render(
      <DocumentAnnotationOverlay
        annotations={[ANN]}
        containerWidth={1000}
        containerHeight={500}
        rotation={90}
      />
    );
    // x = (1 - y - height) * w = (1 - 0.2 - 0.1) * 1000
    expect(Number(document.querySelector('rect')!.getAttribute('x'))).toBeCloseTo(700);

    rerender(
      <DocumentAnnotationOverlay
        annotations={[ANN]}
        containerWidth={1000}
        containerHeight={500}
        rotation={180}
      />
    );
    // x = (1 - x - width) * w = (1 - 0.1 - 0.2) * 1000
    expect(Number(document.querySelector('rect')!.getAttribute('x'))).toBeCloseTo(700);

    rerender(
      <DocumentAnnotationOverlay
        annotations={[ANN]}
        containerWidth={1000}
        containerHeight={500}
        rotation={270}
      />
    );
    // x = y * w = 0.2 * 1000
    expect(Number(document.querySelector('rect')!.getAttribute('x'))).toBeCloseTo(200);
  });

  it('renders custom tooltip while hovered', async () => {
    const user = userEvent.setup();
    render(
      <DocumentAnnotationOverlay
        annotations={[ANN]}
        containerWidth={1000}
        containerHeight={500}
        renderAnnotationTooltip={(a) => <div>Tip:{a.text}</div>}
      />
    );

    await user.hover(document.querySelector('rect')!);
    expect(screen.getByText('Tip:PUMP-101')).toBeInTheDocument();
  });

  it('exposes annotation color helpers', () => {
    expect(getAnnotationColor('asset').stroke).toBe('var(--chart-aurora-color-1)');
    expect(getAllAnnotationColors().file.stroke).toBe('var(--chart-orange-color-1)');
  });
});
