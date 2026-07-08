import type { CdmAsset, CdmTimeSeries, CdmActivity, CdmFile, DataPoint, NodeRef } from './types';

export interface CdmService {
  searchAssets(query: string, limit?: number): Promise<CdmAsset[]>;
  getAsset(ref: NodeRef): Promise<CdmAsset | null>;
  listTimeSeriesForAsset(ref: NodeRef): Promise<CdmTimeSeries[]>;
  getDatapoints(ref: NodeRef, startTime: string, endTime: string, limit?: number): Promise<DataPoint[]>;
  listActivitiesForAsset(ref: NodeRef): Promise<CdmActivity[]>;
  listFilesForAsset(ref: NodeRef): Promise<CdmFile[]>;
}
