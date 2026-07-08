import type { CdmAsset, CdmTimeSeries, CdmActivity, CdmFile, DataPoint, NodeRef } from './types';

export interface CdmService {
  searchAssets(query: string, limit?: number): Promise<CdmAsset[]>;
  getAsset(ref: NodeRef): Promise<CdmAsset | null>;
  listTimeSeriesForAsset(ref: NodeRef, limit?: number): Promise<CdmTimeSeries[]>;
  getDatapoints(ref: NodeRef, startTime: string, endTime: string, limit?: number): Promise<DataPoint[]>;
  listActivitiesForAsset(ref: NodeRef, limit?: number): Promise<CdmActivity[]>;
  listFilesForAsset(ref: NodeRef, limit?: number): Promise<CdmFile[]>;
}
