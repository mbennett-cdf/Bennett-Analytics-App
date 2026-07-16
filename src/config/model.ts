export const MODEL = {
  space: 'cdf_cdm',
  views: {
    asset: { externalId: 'CogniteAsset', version: 'v1' },
    timeSeries: { externalId: 'CogniteTimeSeries', version: 'v1' },
    activity: { externalId: 'CogniteActivity', version: 'v1' },
    file: { externalId: 'CogniteFile', version: 'v1' },
    diagramAnnotation: { externalId: 'CogniteDiagramAnnotation', version: 'v1' },
  },
  properties: {
    asset: {
      name: 'name',
      description: 'description',
      tags: 'tags',
      parent: 'parent',
      root: 'root',
      path: 'path',
    },
    timeSeries: {
      name: 'name',
      description: 'description',
      unit: 'unit',
      type: 'type',
      assets: 'assets',
    },
    activity: {
      name: 'name',
      description: 'description',
      startTime: 'startTime',
      endTime: 'endTime',
      scheduledStartTime: 'scheduledStartTime',
      scheduledEndTime: 'scheduledEndTime',
      assets: 'assets',
    },
    file: {
      name: 'name',
      description: 'description',
      mimeType: 'mimeType',
      isUploaded: 'isUploaded',
      uploadedTime: 'uploadedTime',
      category: 'category',
      directory: 'directory',
      assets: 'assets',
    },
  },
} as const;

export type ModelViewName = keyof typeof MODEL.views;

export type ViewIdentity = {
  space: string;
  externalId: string;
  version: string;
};

export function viewIdentity(viewName: ModelViewName): ViewIdentity {
  const view = MODEL.views[viewName];
  return { space: MODEL.space, externalId: view.externalId, version: view.version };
}

export function viewRef(viewName: ModelViewName): ViewIdentity & { type: 'view' } {
  return { type: 'view', ...viewIdentity(viewName) };
}

export function viewSource(viewName: ModelViewName): { source: ReturnType<typeof viewRef> } {
  return { source: viewRef(viewName) };
}

export function viewPropertyPath(
  viewName: ModelViewName,
  property: string,
): readonly [string, string, string] {
  const view = MODEL.views[viewName];
  return [MODEL.space, `${view.externalId}/${view.version}`, property];
}
