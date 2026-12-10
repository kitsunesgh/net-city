import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import dns from 'node:dns/promises';
import os from 'node:os';
import type {
  BuildingCategory,
  CityEvent,
  ExternalHubId,
  NetworkAppNode,
  RemoteEndpoint,
} from '../shared/types.ts';

const execFileAsync = promisify(execFile);

interface RawConnection {
  protocol: 'TCP' | 'UDP';
  remoteIp: string;
  remotePort: number;
  state: string;
  pid: number;
}

const KNOWN_BROWSER = ['chrome', 'msedge', 'firefox', 'brave', 'opera', 'arc', 'vivaldi', 'safari', 'zen'];
const KNOWN_DEV = [
  'code',
  'node',
  'git',
  'python',
  'python3',
  'cargo',
  'rustc',
  'go',
  'docker',
  'antigravity',
  'cursor',
  'wsl',
  'ssh',
  'pwsh',
  'powershell',
  'java',
  'dotnet',
  'language_server',
];
const KNOWN_MEDIA = [
  'discord',
  'spotify',
  'steam',
  'steamwebhelper',
  'telegram',
  'whatsapp',
  'obs64',
  'vlc',
  'slack',
  'teams',
  'zoom',
  'epicgameslauncher',
  'riotclient',
  'valorant',
  'league',
];
const KNOWN_SYSTEM = [
  'svchost',
  'system',
  'lsass',
  'services',
  'searchhost',
  'widgets',
  'onedrive',
  'explorer',
  'spoolsv',
  'msmpeng',
  'nissrv',
  'backgroundtaskhost',
  'runtimebroker',
  'sihost',
  'taskhostw',
  'wininit',
  'winword',
  'excel',
  'outlook',
];
const KNOWN_SECURITY = ['msmpeng', 'defender', 'wireguard', 'openvpn', 'tailscaled', 'cloudflare', 'warp'];

const SUSPICIOUS_PORTS = new Set([22, 23, 3389, 4444, 5900, 6667, 9001, 1337, 31337]);

function classifyApp(rawName: string): BuildingCategory {
  const lower = rawName.toLowerCase().replace(/\.exe$/i, '');
  if (KNOWN_SECURITY.some((k) => lower.includes(k))) return 'security';
  if (KNOWN_BROWSER.some((k) => lower.includes(k))) return 'browser';
  if (KNOWN_DEV.some((k) => lower.includes(k))) return 'dev';
  if (KNOWN_MEDIA.some((k) => lower.includes(k))) return 'media';
  if (KNOWN_SYSTEM.some((k) => lower.includes(k))) return 'system';
  return 'other';
}

function prettifyName(rawName: string): string {
  const clean = rawName.replace(/\.exe$/i, '');
  const map: Record<string, string> = {
    chrome: 'Google Chrome',
    msedge: 'Microsoft Edge',
    firefox: 'Firefox',
    brave: 'Brave Tarayıcı',
    code: 'VS Code',
    node: 'Node.js',
    discord: 'Discord',
    spotify: 'Spotify',
    steam: 'Steam',
    steamwebhelper: 'Steam Web',
    riotclientservices: 'Riot Client',
    svchost: 'Windows Servisleri',
    system: 'Sistem Çekirdeği',
    onedrive: 'OneDrive',
    telegram: 'Telegram',
    docker: 'Docker Engine',
    antigravity: 'Antigravity',
    winword: 'Microsoft Word',
    searchhost: 'Windows Arama',
  };
  const key = clean.toLowerCase();
  if (map[key]) return map[key];
  return clean.length > 20 ? `${clean.slice(0, 18)}…` : clean;
}

function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip) return true;
  const clean = ip.replace(/^\[|\]$/g, '');
  if (
    clean === '0.0.0.0' ||
    clean === '::' ||
    clean === '::1' ||
    clean === '*' ||
    clean.startsWith('127.') ||
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('169.254.') ||
    clean.startsWith('fe80:') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd')
  ) {
    return true;
  }
  if (clean.startsWith('172.')) {
    const second = Number(clean.split('.')[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

// Human-readable service recognition from common IP prefixes or reverse DNS hostname
function identifyService(ip: string, port: number, isExternal: boolean, rdns?: string): {
  serviceName: string;
  hub: ExternalHubId;
} {
  if (!isExternal) {
    if (ip === '127.0.0.1' || ip === '::1') return { serviceName: 'Yerel Bilgisayar (Loopback)', hub: 'dns' };
    return { serviceName: 'Yerel Ağ (LAN)', hub: 'dns' };
  }
  if (port === 53 || port === 853) {
    if (ip === '1.1.1.1' || ip === '1.0.0.1') return { serviceName: 'Cloudflare DNS', hub: 'dns' };
    if (ip === '8.8.8.8' || ip === '8.8.4.4') return { serviceName: 'Google DNS', hub: 'dns' };
    return { serviceName: 'DNS Sunucusu', hub: 'dns' };
  }

  const host = (rdns || '').toLowerCase();
  if (host.includes('1e100.net') || host.includes('google') || ip.startsWith('142.250.') || ip.startsWith('172.217.') || ip.startsWith('216.58.')) {
    return { serviceName: 'Google / YouTube', hub: 'web' };
  }
  if (host.includes('cloudflare') || ip.startsWith('104.16.') || ip.startsWith('104.18.') || ip.startsWith('172.64.') || ip.startsWith('172.67.') || ip.startsWith('162.159.')) {
    return { serviceName: 'Cloudflare CDN', hub: 'cloud' };
  }
  if (host.includes('github') || ip.startsWith('140.82.')) {
    return { serviceName: 'GitHub', hub: 'cloud' };
  }
  if (host.includes('riot') || ip.startsWith('104.160.') || ip.startsWith('162.249.')) {
    return { serviceName: 'Riot Games', hub: 'gaming' };
  }
  if (host.includes('valve') || host.includes('steam') || ip.startsWith('155.133.') || ip.startsWith('162.254.')) {
    return { serviceName: 'Steam / Valve', hub: 'gaming' };
  }
  if (host.includes('discord') || ip.startsWith('66.22.')) {
    return { serviceName: 'Discord', hub: 'gaming' };
  }
  if (host.includes('microsoft') || host.includes('msn') || host.includes('azure') || ip.startsWith('20.') || ip.startsWith('13.107.') || ip.startsWith('52.') || ip.startsWith('4.150.')) {
    return { serviceName: 'Microsoft / Azure', hub: 'cloud' };
  }
  if (host.includes('amazonaws') || ip.startsWith('54.') || ip.startsWith('3.') || ip.startsWith('18.') || ip.startsWith('34.') || ip.startsWith('35.')) {
    return { serviceName: 'Amazon AWS', hub: 'cloud' };
  }
  if (host.includes('akamai') || ip.startsWith('23.') || ip.startsWith('104.64.')) {
    return { serviceName: 'Akamai CDN', hub: 'web' };
  }
  if (host.includes('fastly') || ip.startsWith('151.101.')) {
    return { serviceName: 'Fastly CDN', hub: 'web' };
  }
  if (host.includes('facebook') || host.includes('fbcdn') || host.includes('whatsapp') || ip.startsWith('157.240.') || ip.startsWith('31.13.')) {
    return { serviceName: 'Meta / WhatsApp', hub: 'web' };
  }
  if (ip.startsWith('149.154.') || ip.startsWith('91.108.')) {
    return { serviceName: 'Telegram', hub: 'web' };
  }
  if (host) {
    const parts = host.split('.');
    const clean = parts.length >= 2 ? `${parts[parts.length - 2]}.${parts[parts.length - 1]}` : host;
    return { serviceName: clean, hub: port === 443 || port === 80 ? 'web' : 'cloud' };
  }

  return {
    serviceName: port === 443 || port === 80 ? 'Web Sunucusu' : `Dış Sunucu (:${port})`,
    hub: port === 443 || port === 80 ? 'web' : 'cloud',
  };
}

function parseAddress(token: string): { ip: string; port: number } | null {
  if (!token || token === '*:*') return null;
  if (token.startsWith('[')) {
    const endBracket = token.lastIndexOf(']');
    if (endBracket === -1) return null;
    const ip = token.slice(1, endBracket);
    const portStr = token.slice(endBracket + 2);
    const port = Number(portStr);
    return { ip, port: Number.isFinite(port) ? port : 0 };
  }
  const lastColon = token.lastIndexOf(':');
  if (lastColon === -1) return null;
  const ip = token.slice(0, lastColon);
  const port = Number(token.slice(lastColon + 1));
  return { ip, port: Number.isFinite(port) ? port : 0 };
}

export class NetworkCollector {
  private pidNameCache = new Map<number, string>();
  private lastPidRefresh = 0;
  private knownEndpoints = new Map<string, number>();
  private rdnsCache = new Map<string, string>();
  private rdnsPending = new Set<string>();
  private trustedApps = new Set<string>();
  private baselineEstablished = false;
  private pollCount = 0;

  private lastNetSample: { rx: number; tx: number; ts: number } | null = null;
  private currentRxBps = 0;
  private currentTxBps = 0;
  private events: CityEvent[] = [];

  constructor() {
    this.pushEvent('info', 'Canlı Ağ İzleyici Hazır', 'Gerçek soketler, uygulamalar ve yerel ağ cihazları okunuyor.');
  }

  public trustApp(appId: string): void {
    this.trustedApps.add(appId);
    this.pushEvent('info', 'Güvenilir İşaretlendi', `${appId} için uyarı kapatıldı.`, appId);
  }

  public getEvents(): CityEvent[] {
    return this.events;
  }

  public getThroughput(): { rxBytesPerSec: number; txBytesPerSec: number } {
    return {
      rxBytesPerSec: this.currentRxBps,
      txBytesPerSec: this.currentTxBps,
    };
  }

  private pushEvent(
    severity: CityEvent['severity'],
    title: string,
    detail: string,
    buildingId?: string,
  ): void {
    const evt: CityEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      severity,
      title,
      detail,
      buildingId,
    };
    this.events.unshift(evt);
    if (this.events.length > 35) {
      this.events.length = 35;
    }
  }

  private queueRdns(ip: string): void {
    if (this.rdnsCache.has(ip) || this.rdnsPending.has(ip) || this.rdnsPending.size > 12) return;
    this.rdnsPending.add(ip);
    void Promise.race([
      dns.reverse(ip),
      new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 900)),
    ])
      .then((names) => {
        this.rdnsCache.set(ip, names[0] || '');
      })
      .catch(() => {
        this.rdnsCache.set(ip, '');
      })
      .finally(() => {
        this.rdnsPending.delete(ip);
      });
  }

  private async refreshPidNames(): Promise<void> {
    const now = Date.now();
    if (now - this.lastPidRefresh < 4500 && this.pidNameCache.size > 0) {
      return;
    }
    this.lastPidRefresh = now;

    if (os.platform() === 'win32') {
      try {
        const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], {
          windowsHide: true,
          timeout: 4000,
          maxBuffer: 4 * 1024 * 1024,
        });
        const nextMap = new Map<number, string>();
        for (const line of stdout.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const match = trimmed.match(/^"([^"]+)","(\d+)"/);
          if (match) nextMap.set(Number(match[2]), match[1]);
        }
        if (nextMap.size > 0) this.pidNameCache = nextMap;
      } catch {
        // keep cache
      }
    } else {
      try {
        const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,comm='], {
          timeout: 3000,
          maxBuffer: 2 * 1024 * 1024,
        });
        const nextMap = new Map<number, string>();
        for (const line of stdout.split(/\r?\n/)) {
          const m = line.trim().match(/^(\d+)\s+(.+)$/);
          if (m) nextMap.set(Number(m[1]), m[2].trim());
        }
        if (nextMap.size > 0) this.pidNameCache = nextMap;
      } catch {
        // ignore
      }
    }
  }

  private async collectRawConnections(): Promise<RawConnection[]> {
    const results: RawConnection[] = [];

    if (os.platform() === 'win32') {
      try {
        const { stdout } = await execFileAsync('netstat', ['-ano'], {
          windowsHide: true,
          timeout: 4000,
          maxBuffer: 6 * 1024 * 1024,
        });

        for (const rawLine of stdout.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line.startsWith('TCP') && !line.startsWith('UDP')) continue;
          const parts = line.split(/\s+/);
          if (parts[0] === 'TCP' && parts.length >= 5) {
            const remote = parseAddress(parts[2]);
            const state = parts[3];
            const pid = Number(parts[4]);
            if (!remote || !Number.isFinite(pid) || pid <= 0) continue;
            if (state === 'LISTENING') continue;
            results.push({
              protocol: 'TCP',
              remoteIp: remote.ip,
              remotePort: remote.port,
              state,
              pid,
            });
          } else if (parts[0] === 'UDP' && parts.length >= 4) {
            const pid = Number(parts[3]);
            if (!Number.isFinite(pid) || pid <= 0) continue;
            const local = parseAddress(parts[1]);
            if (!local) continue;
            results.push({
              protocol: 'UDP',
              remoteIp: '0.0.0.0',
              remotePort: local.port,
              state: 'OPEN',
              pid,
            });
          }
        }
      } catch {
        // ignore
      }
    } else {
      try {
        const { stdout } = await execFileAsync('ss', ['-tunp'], {
          timeout: 3000,
          maxBuffer: 4 * 1024 * 1024,
        });
        for (const line of stdout.split(/\r?\n/).slice(1)) {
          const parts = line.trim().split(/\s+/);
          if (parts.length < 6) continue;
          const proto = parts[0].toUpperCase().startsWith('UDP') ? 'UDP' : 'TCP';
          const remote = parseAddress(parts[5]);
          const pidMatch = line.match(/pid=(\d+)/);
          if (!remote || !pidMatch) continue;
          results.push({
            protocol: proto,
            remoteIp: remote.ip,
            remotePort: remote.port,
            state: parts[1] || 'ESTAB',
            pid: Number(pidMatch[1]),
          });
        }
      } catch {
        // ignore
      }
    }

    return results;
  }

  private async sampleInterfaceBytes(): Promise<void> {
    if (os.platform() === 'win32') {
      try {
        const { stdout } = await execFileAsync(
          'powershell',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            '$s = Get-NetAdapterStatistics | Measure-Object -Property ReceivedBytes,SentBytes -Sum; "$($s[0].Sum),$($s[1].Sum)"',
          ],
          { windowsHide: true, timeout: 4000 },
        );
        const [rxStr, txStr] = stdout.trim().split(',');
        const rx = Number(rxStr);
        const tx = Number(txStr);
        const now = Date.now();
        if (Number.isFinite(rx) && Number.isFinite(tx)) {
          if (this.lastNetSample) {
            const dt = Math.max(0.5, (now - this.lastNetSample.ts) / 1000);
            const dRx = Math.max(0, rx - this.lastNetSample.rx);
            const dTx = Math.max(0, tx - this.lastNetSample.tx);
            this.currentRxBps = Math.round(dRx / dt);
            this.currentTxBps = Math.round(dTx / dt);
          }
          this.lastNetSample = { rx, tx, ts: now };
        }
      } catch {
        // ignore
      }
    }
  }

  public async poll(): Promise<NetworkAppNode[]> {
    this.pollCount += 1;
    await Promise.all([this.refreshPidNames(), this.sampleInterfaceBytes()]);
    const rawConnections = await this.collectRawConnections();
    const now = Date.now();

    const grouped = new Map<
      string,
      {
        rawName: string;
        pids: Set<number>;
        endpoints: Map<string, RemoteEndpoint>;
        totalCount: number;
      }
    >();

    for (const conn of rawConnections) {
      const rawName = this.pidNameCache.get(conn.pid) || `PID-${conn.pid}`;
      const appId = `app-${rawName.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;

      let entry = grouped.get(appId);
      if (!entry) {
        entry = {
          rawName,
          pids: new Set<number>(),
          endpoints: new Map<string, RemoteEndpoint>(),
          totalCount: 0,
        };
        grouped.set(appId, entry);
      }

      entry.pids.add(conn.pid);
      entry.totalCount += 1;

      const isExternal = !isPrivateOrLocalIp(conn.remoteIp);
      if (conn.remoteIp === '0.0.0.0' && conn.protocol === 'UDP') continue;

      if (isExternal) {
        this.queueRdns(conn.remoteIp);
      }

      const knownKey = `${appId}|${conn.remoteIp}`;
      let firstSeen = this.knownEndpoints.get(knownKey);
      let isNew = false;

      if (!firstSeen) {
        firstSeen = now;
        this.knownEndpoints.set(knownKey, firstSeen);
        if (this.baselineEstablished && isExternal) isNew = true;
      } else if (this.baselineEstablished && isExternal && now - firstSeen < 40_000) {
        isNew = true;
      }

      const rdns = this.rdnsCache.get(conn.remoteIp);
      const { serviceName, hub } = identifyService(conn.remoteIp, conn.remotePort, isExternal, rdns);

      const epKey = `${conn.protocol}:${conn.remoteIp}:${conn.remotePort}`;
      if (!entry.endpoints.has(epKey)) {
        entry.endpoints.set(epKey, {
          ip: conn.remoteIp,
          port: conn.remotePort,
          protocol: conn.protocol,
          state: conn.state,
          isExternal,
          isNew,
          serviceName,
          hub,
          firstSeen,
        });
      }
    }

    const totalBps = Math.max(4_000, this.currentRxBps + this.currentTxBps);
    const nodes: NetworkAppNode[] = [];

    for (const [appId, entry] of grouped.entries()) {
      const endpoints = Array.from(entry.endpoints.values());
      const externalEndpoints = endpoints.filter((e) => e.isExternal);
      const externalCount = externalEndpoints.length;

      const serviceSet = new Set<string>();
      for (const ep of externalEndpoints) {
        serviceSet.add(ep.serviceName);
      }
      if (serviceSet.size === 0 && endpoints.length > 0) {
        serviceSet.add('Yerel Ağ');
      }

      const category = classifyApp(entry.rawName);
      const displayName = prettifyName(entry.rawName);
      const trusted = this.trustedApps.has(appId);

      const newExternal = externalEndpoints.filter((e) => e.isNew);
      const suspiciousPort = externalEndpoints.find((e) => SUSPICIOUS_PORTS.has(e.port));

      let hasAlert = false;
      let alertReason: string | undefined;

      if (!trusted) {
        if (suspiciousPort) {
          hasAlert = true;
          alertReason = `Olağandışı harici port bağlantısı: ${suspiciousPort.ip}:${suspiciousPort.port}`;
        } else if (newExternal.length > 0 && category === 'other') {
          hasAlert = true;
          alertReason = `Tanınmayan uygulama yeni dış sunucuya bağlandı (${newExternal[0].serviceName} · ${newExternal[0].ip})`;
        }
      }

      if (hasAlert && newExternal.length > 0 && now - newExternal[0].firstSeen < 3500) {
        this.pushEvent(
          'alert',
          `Yeni Bağlantı: ${displayName}`,
          `${newExternal[0].serviceName} (${newExternal[0].ip}:${newExternal[0].port})`,
          appId,
        );
      }

      nodes.push({
        id: appId,
        name: entry.rawName,
        displayName,
        pids: Array.from(entry.pids).slice(0, 8),
        category,
        connectionCount: entry.totalCount,
        externalCount,
        estimatedTrafficKbps: 0,
        endpoints: endpoints.slice(0, 18),
        connectedServices: Array.from(serviceSet).slice(0, 5),
        hasAlert,
        alertReason,
        trusted,
        lastActive: now,
      });
    }

    const totalWeight = nodes.reduce((acc, n) => acc + n.externalCount * 3 + n.connectionCount, 0) || 1;
    for (const node of nodes) {
      const weight = node.externalCount * 3 + node.connectionCount;
      node.estimatedTrafficKbps = Math.round(((totalBps * (weight / totalWeight)) / 1024) * 10) / 10;
    }

    nodes.sort((a, b) => {
      if (a.hasAlert !== b.hasAlert) return a.hasAlert ? -1 : 1;
      if (b.externalCount !== a.externalCount) return b.externalCount - a.externalCount;
      return b.connectionCount - a.connectionCount;
    });

    if (this.pollCount >= 2 && !this.baselineEstablished) {
      this.baselineEstablished = true;
      this.pushEvent(
        'info',
        'Ağ Haritası Oluşturuldu',
        `${nodes.length} aktif uygulama canlı olarak izleniyor.`,
      );
    }

    return nodes.slice(0, 15);
  }
}
