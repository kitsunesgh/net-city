export type BuildingCategory =
  | 'browser'
  | 'dev'
  | 'media'
  | 'system'
  | 'security'
  | 'unknown'
  | 'storage';

export type DistrictType = 'network' | 'storage';

export type GatewayType = 'cloud' | 'web' | 'dns' | 'unknown';

export interface RemoteEndpoint {
  ip: string;
  port: number;
  protocol: 'TCP' | 'UDP';
  state: string;
  isExternal: boolean;
  isNew: boolean;
  gateway: GatewayType;
  firstSeen: number;
}

export interface NetworkAppNode {
  id: string;
  name: string;
  displayName: string;
  pids: number[];
  category: BuildingCategory;
  connectionCount: number;
  externalCount: number;
  estimatedTrafficKbps: number;
  endpoints: RemoteEndpoint[];
  hasAlert: boolean;
  alertReason?: string;
  trusted: boolean;
  lastActive: number;
}

export interface StorageFolderNode {
  id: string;
  name: string;
  fullPath: string;
  sizeBytes: number;
  fileCount: number;
  sharePercent: number;
  category: 'storage';
  isScanning?: boolean;
}

export interface DriveInfo {
  rootPath: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
}

export interface CityEvent {
  id: string;
  timestamp: number;
  severity: 'info' | 'traffic' | 'warning' | 'alert';
  title: string;
  detail: string;
  buildingId?: string;
}

export interface CitySnapshot {
  timestamp: number;
  mode: 'live' | 'demo';
  hostname: string;
  platform: string;
  rxBytesPerSec: number;
  txBytesPerSec: number;
  totalConnections: number;
  externalConnections: number;
  activeAlerts: number;
  scanPath: string;
  isDiskScanning: boolean;
  drive: DriveInfo;
  apps: NetworkAppNode[];
  folders: StorageFolderNode[];
  events: CityEvent[];
}

export type CityTheme = 'cyber-night' | 'synth-dusk' | 'arctic-minimal';

export interface SelectedBuilding {
  id: string;
  district: DistrictType;
  app?: NetworkAppNode;
  folder?: StorageFolderNode;
}
