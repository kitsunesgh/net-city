export type BuildingCategory =
  | 'browser'
  | 'dev'
  | 'media'
  | 'system'
  | 'security'
  | 'other'
  | 'router'
  | 'lan-device'
  | 'storage';

export type DistrictType = 'apps' | 'lan' | 'storage';

export type ExternalHubId = 'web' | 'cloud' | 'gaming' | 'dns';

export interface RemoteEndpoint {
  ip: string;
  port: number;
  protocol: 'TCP' | 'UDP';
  state: string;
  isExternal: boolean;
  isNew: boolean;
  serviceName: string;
  hub: ExternalHubId;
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
  connectedServices: string[];
  hasAlert: boolean;
  alertReason?: string;
  trusted: boolean;
  lastActive: number;
}

export interface LanServiceInfo {
  port: number;
  name: string;
  description: string;
}

export interface LanDeviceNode {
  id: string;
  ip: string;
  mac: string;
  hostname?: string;
  customName?: string;
  vendor: string;
  deviceKind: 'router' | 'this-pc' | 'phone' | 'computer' | 'tv' | 'printer' | 'iot' | 'device';
  displayName: string;
  interfaceIp: string;
  isGateway: boolean;
  isSelf: boolean;
  isOnline: boolean;
  latencyMs: number | null;
  openServices: LanServiceInfo[];
  upnpInfo?: string;
  httpTitle?: string;
  activitySummary: string;
  directAppsFromThisPc: string[];
  lastSeen: number;
  connectedToGateway: boolean;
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
  severity: 'info' | 'warning' | 'alert';
  title: string;
  detail: string;
  buildingId?: string;
}

export interface CitySnapshot {
  timestamp: number;
  hostname: string;
  localIp: string;
  gatewayIp: string;
  platform: string;
  rxBytesPerSec: number;
  txBytesPerSec: number;
  totalConnections: number;
  externalConnections: number;
  activeAlerts: number;
  scanPath: string;
  isDiskScanning: boolean;
  isLanProbing: boolean;
  drive: DriveInfo;
  apps: NetworkAppNode[];
  lanDevices: LanDeviceNode[];
  folders: StorageFolderNode[];
  events: CityEvent[];
}

export type CityTheme = 'daylight' | 'golden-hour' | 'evening';
