import { describe, expect, it } from 'vitest';

import { MODEL, viewIdentity, viewPropertyPath, viewRef, viewSource } from './model';

describe('MODEL', () => {
  it('defines the CDM space and asset view identifiers', () => {
    expect(MODEL.space).toBe('cdf_cdm');
    expect(MODEL.views.asset).toEqual({ externalId: 'CogniteAsset', version: 'v1' });
  });
});

describe(viewRef.name, () => {
  it('returns a typed view reference for SDK calls', () => {
    expect(viewRef('timeSeries')).toEqual({
      type: 'view',
      space: 'cdf_cdm',
      externalId: 'CogniteTimeSeries',
      version: 'v1',
    });
  });
});

describe(viewSource.name, () => {
  it('wraps a view reference for instance list sources', () => {
    expect(viewSource('file')).toEqual({
      source: {
        type: 'view',
        space: 'cdf_cdm',
        externalId: 'CogniteFile',
        version: 'v1',
      },
    });
  });
});

describe(viewIdentity.name, () => {
  it('returns space and view identifiers without the SDK type field', () => {
    expect(viewIdentity('activity')).toEqual({
      space: 'cdf_cdm',
      externalId: 'CogniteActivity',
      version: 'v1',
    });
  });
});

describe(viewPropertyPath.name, () => {
  it('builds the property path tuple used in DM filters', () => {
    expect(viewPropertyPath('activity', MODEL.properties.activity.startTime)).toEqual([
      'cdf_cdm',
      'CogniteActivity/v1',
      'startTime',
    ]);
  });
});
