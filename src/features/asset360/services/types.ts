export interface NodeRef {
  space: string;
  externalId: string;
}

export interface CdmAsset {
  space: string;
  externalId: string;
  name: string;
  description: string;
  tags: string[];
  parent: NodeRef | null;
  root: NodeRef | null;
  path: NodeRef[];
}

export interface CdmTimeSeries {
  space: string;
  externalId: string;
  name: string;
  description: string | null;
  unit: string | null;
  type: 'numeric' | 'string' | 'state' | null;
}

export interface CdmActivity {
  space: string;
  externalId: string;
  name: string;
  description: string;
  startTime: string | null;
  endTime: string | null;
  scheduledStartTime: string | null;
  scheduledEndTime: string | null;
}

export interface CdmFile {
  space: string;
  externalId: string;
  internalId: number | null;
  name: string;
  description: string | null;
  mimeType: string | null;
  isUploaded: boolean;
  uploadedTime: string | null;
  category: string | null;
  directory: string | null;
}

export interface DataPoint {
  timestamp: number;
  value: number;
}
