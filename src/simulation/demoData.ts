import type { CityEvent, CitySnapshot, NetworkAppNode, StorageFolderNode } from '../../shared/types.ts';

const DEMO_APPS_BASE: Omit<NetworkAppNode, 'lastActive'>[] = [
  {
    id: 'app-chrome',
    name: 'chrome.exe',
    displayName: 'Google Chrome',
    pids: [14220, 14804, 15102],
    category: 'browser',
    connectionCount: 28,
    externalCount: 19,
    estimatedTrafficKbps: 1480,
    endpoints: [
      { ip: '142.250.187.174', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'web', firstSeen: Date.now() - 180000 },
      { ip: '104.18.32.7', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 95000 },
      { ip: '151.101.65.140', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'web', firstSeen: Date.now() - 60000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-vscode',
    name: 'Code.exe',
    displayName: 'VS Code',
    pids: [9840, 10212],
    category: 'dev',
    connectionCount: 16,
    externalCount: 9,
    estimatedTrafficKbps: 640,
    endpoints: [
      { ip: '140.82.121.4', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 240000 },
      { ip: '127.0.0.1', port: 5173, protocol: 'TCP', state: 'ESTABLISHED', isExternal: false, isNew: false, gateway: 'dns', firstSeen: Date.now() - 120000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-discord',
    name: 'Discord.exe',
    displayName: 'Discord',
    pids: [6120, 6288],
    category: 'media',
    connectionCount: 14,
    externalCount: 11,
    estimatedTrafficKbps: 520,
    endpoints: [
      { ip: '162.159.135.234', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 320000 },
      { ip: '66.22.214.12', port: 50004, protocol: 'UDP', state: 'OPEN', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 150000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-spotify',
    name: 'Spotify.exe',
    displayName: 'Spotify',
    pids: [7440],
    category: 'media',
    connectionCount: 9,
    externalCount: 7,
    estimatedTrafficKbps: 380,
    endpoints: [
      { ip: '35.186.224.47', port: 4070, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 400000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-node',
    name: 'node.exe',
    displayName: 'Node.js Sunucu',
    pids: [18904, 19012],
    category: 'dev',
    connectionCount: 12,
    externalCount: 4,
    estimatedTrafficKbps: 410,
    endpoints: [
      { ip: '127.0.0.1', port: 3456, protocol: 'TCP', state: 'ESTABLISHED', isExternal: false, isNew: false, gateway: 'dns', firstSeen: Date.now() - 90000 },
      { ip: '104.16.25.34', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'web', firstSeen: Date.now() - 80000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-steam',
    name: 'steam.exe',
    displayName: 'Steam',
    pids: [4912],
    category: 'media',
    connectionCount: 19,
    externalCount: 15,
    estimatedTrafficKbps: 2150,
    endpoints: [
      { ip: '155.133.248.35', port: 27019, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 500000 },
      { ip: '162.254.197.42', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'web', firstSeen: Date.now() - 210000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-svchost',
    name: 'svchost.exe',
    displayName: 'Windows Servisleri',
    pids: [1124, 1688, 2044],
    category: 'system',
    connectionCount: 15,
    externalCount: 6,
    estimatedTrafficKbps: 185,
    endpoints: [
      { ip: '1.1.1.1', port: 53, protocol: 'UDP', state: 'OPEN', isExternal: true, isNew: false, gateway: 'dns', firstSeen: Date.now() - 600000 },
      { ip: '20.190.159.4', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'web', firstSeen: Date.now() - 320000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-docker',
    name: 'dockerd.exe',
    displayName: 'Docker Engine',
    pids: [8812],
    category: 'dev',
    connectionCount: 10,
    externalCount: 5,
    estimatedTrafficKbps: 520,
    endpoints: [
      { ip: '54.236.113.205', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 180000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-wireguard',
    name: 'wireguard.exe',
    displayName: 'WireGuard VPN',
    pids: [3320],
    category: 'security',
    connectionCount: 6,
    externalCount: 4,
    estimatedTrafficKbps: 890,
    endpoints: [
      { ip: '193.138.218.74', port: 51820, protocol: 'UDP', state: 'OPEN', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 720000 },
    ],
    hasAlert: false,
    trusted: true,
  },
  {
    id: 'app-sync-agent',
    name: 'telemetry_sync.exe',
    displayName: 'Bilinmeyen İstemci',
    pids: [22490],
    category: 'unknown',
    connectionCount: 7,
    externalCount: 5,
    estimatedTrafficKbps: 740,
    endpoints: [
      { ip: '185.220.101.42', port: 4444, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: true, gateway: 'unknown', firstSeen: Date.now() - 8000 },
      { ip: '91.198.174.192', port: 8443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: true, gateway: 'unknown', firstSeen: Date.now() - 5000 },
    ],
    hasAlert: true,
    alertReason: 'Tanınmayan uygulama yeni dış sunucuya (185.220.101.42:4444) bağlantı açtı',
    trusted: false,
  },
  {
    id: 'app-antigravity',
    name: 'antigravity.exe',
    displayName: 'Antigravity AI',
    pids: [17310],
    category: 'dev',
    connectionCount: 11,
    externalCount: 7,
    estimatedTrafficKbps: 920,
    endpoints: [
      { ip: '142.250.74.106', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'cloud', firstSeen: Date.now() - 200000 },
    ],
    hasAlert: false,
    trusted: false,
  },
  {
    id: 'app-telegram',
    name: 'Telegram.exe',
    displayName: 'Telegram',
    pids: [12904],
    category: 'media',
    connectionCount: 8,
    externalCount: 6,
    estimatedTrafficKbps: 260,
    endpoints: [
      { ip: '149.154.167.91', port: 443, protocol: 'TCP', state: 'ESTABLISHED', isExternal: true, isNew: false, gateway: 'web', firstSeen: Date.now() - 250000 },
    ],
    hasAlert: false,
    trusted: false,
  },
];

const DEMO_FOLDERS: StorageFolderNode[] = [
  { id: 'disk-games', name: 'Oyunlar', fullPath: 'C:\\Oyunlar', sizeBytes: 148.4 * 1024 ** 3, fileCount: 48210, sharePercent: 36.2, category: 'storage' },
  { id: 'disk-videos', name: 'Videolar & Kayıtlar', fullPath: 'C:\\Users\\Kullanici\\Videos', sizeBytes: 86.2 * 1024 ** 3, fileCount: 1420, sharePercent: 21.0, category: 'storage' },
  { id: 'disk-projects', name: 'Projeler', fullPath: 'C:\\Projeler', sizeBytes: 54.8 * 1024 ** 3, fileCount: 112400, sharePercent: 13.4, category: 'storage' },
  { id: 'disk-downloads', name: 'İndirilenler', fullPath: 'C:\\Users\\Kullanici\\Downloads', sizeBytes: 42.1 * 1024 ** 3, fileCount: 3890, sharePercent: 10.3, category: 'storage' },
  { id: 'disk-docker', name: 'Docker İmajları', fullPath: 'C:\\ProgramData\\Docker', sizeBytes: 31.5 * 1024 ** 3, fileCount: 19400, sharePercent: 7.7, category: 'storage' },
  { id: 'disk-photos', name: 'Fotoğraflar', fullPath: 'C:\\Users\\Kullanici\\Pictures', sizeBytes: 24.6 * 1024 ** 3, fileCount: 8620, sharePercent: 6.0, category: 'storage' },
  { id: 'disk-appdata', name: 'AppData Önbellek', fullPath: 'C:\\Users\\Kullanici\\AppData', sizeBytes: 14.3 * 1024 ** 3, fileCount: 34210, sharePercent: 3.5, category: 'storage' },
  { id: 'disk-docs', name: 'Belgeler', fullPath: 'C:\\Users\\Kullanici\\Documents', sizeBytes: 7.9 * 1024 ** 3, fileCount: 4120, sharePercent: 1.9, category: 'storage' },
];

export class DemoSimulator {
  private trustedIds = new Set<string>(['app-wireguard']);
  private alertIds = new Set<string>(['app-sync-agent']);
  private tick = 0;
  private events: CityEvent[] = [
    {
      id: 'demo-evt-1',
      timestamp: Date.now() - 12000,
      severity: 'alert',
      title: 'Yeni Dış Bağlantı: Bilinmeyen İstemci',
      detail: '185.220.101.42:4444 (TCP) üzerinde aktif veri akışı',
      buildingId: 'app-sync-agent',
    },
    {
      id: 'demo-evt-2',
      timestamp: Date.now() - 25000,
      severity: 'traffic',
      title: 'Yüksek Trafik: Steam',
      detail: 'Bulut geçidine 2.1 MB/s indirme akışı tespit edildi',
      buildingId: 'app-steam',
    },
    {
      id: 'demo-evt-3',
      timestamp: Date.now() - 48000,
      severity: 'info',
      title: 'Depolama Gökdelenleri Hazır',
      detail: '8 ana klasör 409.8 GB veriyle haritalandı',
    },
  ];

  public trustApp(appId: string): void {
    this.trustedIds.add(appId);
    this.alertIds.delete(appId);
    this.events.unshift({
      id: `demo-trust-${Date.now()}`,
      timestamp: Date.now(),
      severity: 'info',
      title: 'Alarm Susturuldu',
      detail: `${appId} güvenilir listesine eklendi.`,
      buildingId: appId,
    });
    if (this.events.length > 30) this.events.length = 30;
  }

  public triggerRandomAlert(): string {
    const candidates = DEMO_APPS_BASE.filter((a) => !this.alertIds.has(a.id));
    const pick = candidates[Math.floor(Math.random() * candidates.length)] || DEMO_APPS_BASE[0];
    this.trustedIds.delete(pick.id);
    this.alertIds.add(pick.id);
    this.events.unshift({
      id: `demo-alert-${Date.now()}`,
      timestamp: Date.now(),
      severity: 'alert',
      title: `Alarm: ${pick.displayName}`,
      detail: 'Yeni bilinmeyen harici sunucuya bağlantı (185.220.101.42:4444)',
      buildingId: pick.id,
    });
    if (this.events.length > 30) this.events.length = 30;
    return pick.id;
  }

  public nextSnapshot(): CitySnapshot {
    this.tick += 1;
    const now = Date.now();

    const apps: NetworkAppNode[] = DEMO_APPS_BASE.map((base, i) => {
      const wave = 0.72 + 0.55 * Math.sin(this.tick * 0.65 + i * 1.3);
      const jitter = 0.88 + Math.random() * 0.25;
      const traffic = Math.round(base.estimatedTrafficKbps * wave * jitter);
      const trusted = this.trustedIds.has(base.id);
      const hasAlert = !trusted && this.alertIds.has(base.id);

      return {
        ...base,
        estimatedTrafficKbps: traffic,
        connectionCount: Math.max(2, Math.round(base.connectionCount * (0.88 + Math.random() * 0.24))),
        trusted,
        hasAlert,
        alertReason: hasAlert
          ? base.alertReason || 'Yeni bilinmeyen harici sunucuya bağlantı algılandı (Port 4444)'
          : undefined,
        lastActive: now,
      };
    });

    const totalKbps = apps.reduce((s, a) => s + a.estimatedTrafficKbps, 0);
    const rxBytesPerSec = Math.round(totalKbps * 1024 * 0.72);
    const txBytesPerSec = Math.round(totalKbps * 1024 * 0.28);

    return {
      timestamp: now,
      mode: 'demo',
      hostname: 'NETCITY-DEMO',
      platform: 'Simülasyon Motoru',
      rxBytesPerSec,
      txBytesPerSec,
      totalConnections: apps.reduce((s, a) => s + a.connectionCount, 0),
      externalConnections: apps.reduce((s, a) => s + a.externalCount, 0),
      activeAlerts: apps.filter((a) => a.hasAlert).length,
      scanPath: 'C:\\ (Demo Görünümü)',
      isDiskScanning: false,
      drive: {
        rootPath: 'C:\\',
        totalBytes: 1000 * 1024 ** 3,
        usedBytes: 612 * 1024 ** 3,
        freeBytes: 388 * 1024 ** 3,
      },
      apps,
      folders: DEMO_FOLDERS,
      events: [...this.events],
    };
  }
}
