import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import dns from 'node:dns/promises';
import net from 'node:net';
import dgram from 'node:dgram';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { LanDeviceNode, LanServiceInfo, NetworkAppNode } from '../shared/types.ts';

const execFileAsync = promisify(execFile);
const ALIAS_FILE = path.resolve(process.cwd(), 'server', 'device-aliases.json');

// Key local LAN service ports (probed gently with 320ms timeout)
const SERVICE_PORTS: { port: number; name: string; description: string }[] = [
  { port: 80, name: 'HTTP Web', description: 'Web arayüzü / yönetim paneli' },
  { port: 443, name: 'HTTPS', description: 'Şifreli web servisi' },
  { port: 8080, name: 'Web :8080', description: 'Alternatif web / proxy arayüzü' },
  { port: 53, name: 'DNS', description: 'Ağ isim çözümleme sunucusu' },
  { port: 22, name: 'SSH', description: 'Uzak terminal (Linux / Mac / Sunucu)' },
  { port: 445, name: 'SMB Paylaşım', description: 'Windows dosya & klasör paylaşımı' },
  { port: 3389, name: 'Uzak Masaüstü', description: 'Windows RDP bağlantısı açık' },
  { port: 62078, name: 'Apple iOS', description: 'iPhone / iPad kablosuz senkronizasyon servisi' },
  { port: 8008, name: 'Google Cast', description: 'Chromecast / Android TV yayın alıcısı' },
  { port: 8009, name: 'Cast Kontrol', description: 'Google Cast medya kontrol portu' },
  { port: 7000, name: 'AirPlay', description: 'Apple AirPlay ekran/ses yansıtma' },
  { port: 554, name: 'RTSP Kamera', description: 'IP kamera veya canlı video akışı' },
  { port: 631, name: 'Yazıcı (IPP)', description: 'Ağ yazıcısı yazdırma servisi' },
  { port: 9100, name: 'Yazıcı (RAW)', description: 'JetDirect ağ yazıcısı' },
  { port: 32400, name: 'Plex Medya', description: 'Plex film/müzik sunucusu' },
  { port: 8123, name: 'Home Assistant', description: 'Akıllı ev otomasyon merkezi' },
  { port: 5000, name: 'NAS / Medya', description: 'Ağ depolama (Synology / UPnP)' },
  { port: 5555, name: 'Android ADB', description: 'Android hata ayıklama servisi' },
];

// Expanded real-world MAC OUI prefixes (uppercase XX-XX-XX)
const OUI_VENDORS: Record<string, { vendor: string; kind?: LanDeviceNode['deviceKind'] }> = {
  // Modems / Routers (incl. common Turkish ISP routers: ZTE, Huawei, Zyxel, TP-Link, Keenetic, Nokia, Sagemcom)
  '00-1A-2B': { vendor: 'Modem / Ağ Geçidi', kind: 'router' },
  '50-C7-BF': { vendor: 'TP-Link', kind: 'router' },
  '98-DA-C4': { vendor: 'TP-Link', kind: 'router' },
  'C0-25-E9': { vendor: 'TP-Link', kind: 'router' },
  'E8-48-B8': { vendor: 'TP-Link', kind: 'router' },
  'B0-BE-76': { vendor: 'TP-Link', kind: 'router' },
  '14-CC-20': { vendor: 'TP-Link', kind: 'router' },
  '10-FE-ED': { vendor: 'TP-Link', kind: 'router' },
  'C4-E9-84': { vendor: 'TP-Link', kind: 'router' },
  '60-32-B1': { vendor: 'TP-Link', kind: 'router' },
  'CC-5D-4E': { vendor: 'Zyxel', kind: 'router' },
  '50-67-F0': { vendor: 'Zyxel', kind: 'router' },
  '00-18-E7': { vendor: 'Zyxel', kind: 'router' },
  'E4-18-6B': { vendor: 'Zyxel', kind: 'router' },
  '50-FF-20': { vendor: 'Keenetic', kind: 'router' },
  '70-2E-D9': { vendor: 'Huawei', kind: 'router' },
  '00-E0-FC': { vendor: 'Huawei', kind: 'router' },
  'D4-6A-6A': { vendor: 'Huawei', kind: 'router' },
  '48-DB-50': { vendor: 'Huawei', kind: 'router' },
  '54-25-EA': { vendor: 'Huawei', kind: 'router' },
  'C8-64-C7': { vendor: 'ZTE', kind: 'router' },
  'D4-72-26': { vendor: 'ZTE', kind: 'router' },
  '68-1A-B2': { vendor: 'ZTE', kind: 'router' },
  '34-4B-50': { vendor: 'ZTE', kind: 'router' },
  '9C-6F-52': { vendor: 'ZTE', kind: 'router' },
  '1C-87-2C': { vendor: 'ASUS', kind: 'router' },
  'FC-EC-DA': { vendor: 'Ubiquiti', kind: 'router' },
  '44-D9-E7': { vendor: 'Ubiquiti', kind: 'router' },
  'D4-68-4D': { vendor: 'Sagemcom', kind: 'router' },
  'E0-60-66': { vendor: 'Nokia / Alcatel', kind: 'router' },
  // Apple
  '28-CF-E9': { vendor: 'Apple', kind: 'phone' },
  '3C-06-30': { vendor: 'Apple', kind: 'phone' },
  'A4-83-E7': { vendor: 'Apple', kind: 'computer' },
  'F0-18-98': { vendor: 'Apple', kind: 'computer' },
  'AC-BC-32': { vendor: 'Apple', kind: 'computer' },
  '14-7D-DA': { vendor: 'Apple', kind: 'phone' },
  '78-7B-8A': { vendor: 'Apple', kind: 'computer' },
  'BC-D0-74': { vendor: 'Apple', kind: 'phone' },
  'D0-81-7A': { vendor: 'Apple', kind: 'phone' },
  // Samsung
  '04-D6-AA': { vendor: 'Samsung', kind: 'phone' },
  '5C-3C-27': { vendor: 'Samsung', kind: 'phone' },
  '84-25-DB': { vendor: 'Samsung', kind: 'phone' },
  'C0-BD-D1': { vendor: 'Samsung', kind: 'phone' },
  'A8-7C-01': { vendor: 'Samsung', kind: 'phone' },
  'CC-07-AB': { vendor: 'Samsung', kind: 'tv' },
  '78-BD-BC': { vendor: 'Samsung TV', kind: 'tv' },
  '50-85-69': { vendor: 'Samsung TV', kind: 'tv' },
  // Xiaomi / Redmi / Oppo / Huawei phones
  '64-CC-2E': { vendor: 'Xiaomi', kind: 'phone' },
  '28-6C-07': { vendor: 'Xiaomi', kind: 'phone' },
  '50-64-2B': { vendor: 'Xiaomi', kind: 'phone' },
  'F8-A4-5F': { vendor: 'Xiaomi', kind: 'phone' },
  '7C-1D-D9': { vendor: 'Xiaomi', kind: 'phone' },
  'E4-68-A3': { vendor: 'Huawei', kind: 'phone' },
  // TVs & Consoles & Printers & IoT
  'A8-23-FE': { vendor: 'LG Smart TV', kind: 'tv' },
  '64-99-5D': { vendor: 'LG Electronics', kind: 'tv' },
  '00-D9-D1': { vendor: 'Sony PlayStation', kind: 'tv' },
  '28-3F-69': { vendor: 'Sony', kind: 'tv' },
  '7C-BB-8A': { vendor: 'Nintendo', kind: 'iot' },
  'B8-27-EB': { vendor: 'Raspberry Pi', kind: 'iot' },
  'DC-A6-32': { vendor: 'Raspberry Pi', kind: 'iot' },
  'E4-5F-01': { vendor: 'Raspberry Pi', kind: 'iot' },
  '24-0A-C4': { vendor: 'Espressif (Akıllı Cihaz)', kind: 'iot' },
  '30-AE-A4': { vendor: 'Espressif (Akıllı Cihaz)', kind: 'iot' },
  'A4-CF-12': { vendor: 'Espressif (Akıllı Cihaz)', kind: 'iot' },
  '10-5A-17': { vendor: 'Tuya Akıllı Cihaz', kind: 'iot' },
  '00-17-A4': { vendor: 'HP Yazıcı', kind: 'printer' },
  '3C-D9-2B': { vendor: 'HP', kind: 'printer' },
  '00-26-AB': { vendor: 'Epson Yazıcı', kind: 'printer' },
  // PCs & Motherboards
  '00-E0-4C': { vendor: 'Realtek PC', kind: 'computer' },
  '70-85-C2': { vendor: 'ASRock PC', kind: 'computer' },
  'D8-BB-C1': { vendor: 'MSI PC', kind: 'computer' },
  '04-D4-C4': { vendor: 'ASUS PC', kind: 'computer' },
  '2C-FD-A1': { vendor: 'ASUS PC', kind: 'computer' },
  'B4-2E-99': { vendor: 'Gigabyte PC', kind: 'computer' },
  '18-C0-4D': { vendor: 'Gigabyte PC', kind: 'computer' },
  '00-1B-21': { vendor: 'Intel PC', kind: 'computer' },
  '34-13-E8': { vendor: 'Intel Wi-Fi', kind: 'computer' },
  '48-51-B7': { vendor: 'Intel Wi-Fi', kind: 'computer' },
  '00-24-D7': { vendor: 'Intel Wi-Fi', kind: 'computer' },
  'A4-4C-C8': { vendor: 'Dell', kind: 'computer' },
  'F0-1F-AF': { vendor: 'Dell', kind: 'computer' },
  '00-50-56': { vendor: 'VMware', kind: 'computer' },
  '00-15-5D': { vendor: 'Hyper-V', kind: 'computer' },
};

interface CachedProbe {
  probedAt: number;
  isOnline: boolean;
  latencyMs: number | null;
  pingHostname?: string;
  netbiosName?: string;
  openServices: LanServiceInfo[];
  httpTitle?: string;
}

interface UpnpDiscovery {
  ip: string;
  friendlyName?: string;
  manufacturer?: string;
  modelName?: string;
  serverHeader?: string;
}

function lookupMacInfo(mac: string): { vendor: string; kind: LanDeviceNode['deviceKind']; isPrivateMac: boolean } {
  const norm = mac.toUpperCase().replace(/:/g, '-');
  const prefix = norm.slice(0, 8);
  const found = OUI_VENDORS[prefix];
  if (found) {
    return { vendor: found.vendor, kind: found.kind || 'device', isPrivateMac: false };
  }
  const secondChar = norm[1];
  if (secondChar === '2' || secondChar === '6' || secondChar === 'A' || secondChar === 'E') {
    return { vendor: 'Özel MAC (Telefon/Tablet)', kind: 'phone', isPrivateMac: true };
  }
  return { vendor: 'Bilinmeyen Üretici', kind: 'device', isPrivateMac: false };
}

function isUsableLanIp(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return false;
  if (parts[0] === 0 || parts[0] === 127 || parts[0] >= 224) return false;
  if (parts[0] === 169 && parts[1] === 254) return false;
  if (parts[3] === 255 || parts[3] === 0) return false;
  return true;
}

function probePort(ip: string, port: number, timeoutMs = 320): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (open: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, ip);
  });
}

async function fetchHttpTitle(ip: string, port: number): Promise<string | undefined> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    const url = port === 80 ? `http://${ip}/` : `http://${ip}:${port}/`;
    const res = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    clearTimeout(timer);
    const html = (await res.text()).slice(0, 8192);
    const match = html.match(/<title[^>]*>([^<]{1,80})<\/title>/i);
    if (match) {
      const clean = match[1].replace(/\s+/g, ' ').trim();
      if (clean && !/^40[0-9]|^error|^index of/i.test(clean)) {
        return clean;
      }
    }
  } catch {
    // ignore
  }
  return undefined;
}

async function fetchUpnpXml(locationUrl: string): Promise<{
  friendlyName?: string;
  manufacturer?: string;
  modelName?: string;
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1100);
    const res = await fetch(locationUrl, { signal: controller.signal });
    clearTimeout(timer);
    const xml = await res.text();
    const pick = (tag: string) => {
      const m = xml.match(new RegExp(`<${tag}[^>]*>([^<]{1,80})</${tag}>`, 'i'));
      return m ? m[1].trim() : undefined;
    };
    return {
      friendlyName: pick('friendlyName'),
      manufacturer: pick('manufacturer'),
      modelName: pick('modelName'),
    };
  } catch {
    return {};
  }
}

export class LanScanner {
  private localIp = '127.0.0.1';
  private gatewayIp = '';
  private devices: LanDeviceNode[] = [];
  private aliases = new Map<string, string>(); // key: MAC or IP -> custom Turkish name
  private probeCache = new Map<string, CachedProbe>();
  private upnpCache = new Map<string, UpnpDiscovery>();
  private hostnameCache = new Map<string, string>();

  private lastScan = 0;
  private isProbing = false;
  private lastUpnpScan = 0;

  constructor() {
    void this.loadAliases();
  }

  private async loadAliases(): Promise<void> {
    try {
      const raw = await fs.readFile(ALIAS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, string>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim()) {
          this.aliases.set(k.toUpperCase(), v.trim());
        }
      }
    } catch {
      // No alias file yet
    }
  }

  public async setDeviceAlias(macOrIp: string, name: string): Promise<void> {
    const key = macOrIp.toUpperCase();
    const clean = name.trim();
    if (!clean) {
      this.aliases.delete(key);
    } else {
      this.aliases.set(key, clean);
    }
    try {
      const obj = Object.fromEntries(this.aliases.entries());
      await fs.writeFile(ALIAS_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch {
      // ignore write error
    }
    // Apply immediately to current list
    for (const dev of this.devices) {
      if (dev.mac.toUpperCase() === key || dev.ip.toUpperCase() === key) {
        dev.customName = clean || undefined;
        dev.displayName = clean || dev.hostname || dev.displayName;
      }
    }
  }

  public getState(): {
    localIp: string;
    gatewayIp: string;
    isLanProbing: boolean;
    devices: LanDeviceNode[];
  } {
    return {
      localIp: this.localIp,
      gatewayIp: this.gatewayIp,
      isLanProbing: this.isProbing,
      devices: this.devices,
    };
  }

  public attachDirectPcApps(apps: NetworkAppNode[]): void {
    const ipToApps = new Map<string, Set<string>>();
    for (const app of apps) {
      for (const ep of app.endpoints) {
        if (!ep.isExternal && isUsableLanIp(ep.ip)) {
          let set = ipToApps.get(ep.ip);
          if (!set) {
            set = new Set<string>();
            ipToApps.set(ep.ip, set);
          }
          set.add(app.displayName);
        }
      }
    }

    for (const dev of this.devices) {
      dev.directAppsFromThisPc = Array.from(ipToApps.get(dev.ip) || []);
    }
  }

  private detectLocalNetwork(gatewayIp?: string): { localIp: string; subnetPrefix: string } {
    const nets = os.networkInterfaces();
    const gwPrefix =
      gatewayIp && gatewayIp.split('.').length === 4
        ? `${gatewayIp.split('.').slice(0, 3).join('.')}.`
        : '';

    let bestIp = '127.0.0.1';

    if (gwPrefix) {
      for (const addrs of Object.values(nets)) {
        if (!addrs) continue;
        for (const a of addrs) {
          if (a.family === 'IPv4' && !a.internal && a.address.startsWith(gwPrefix)) {
            bestIp = a.address;
            break;
          }
        }
        if (bestIp !== '127.0.0.1') break;
      }
    }

    if (bestIp === '127.0.0.1') {
      for (const [name, addrs] of Object.entries(nets)) {
        if (!addrs) continue;
        const lower = name.toLowerCase();
        if (
          lower.includes('vethernet') ||
          lower.includes('vmware') ||
          lower.includes('virtualbox') ||
          lower.includes('loopback') ||
          lower.includes('local area connection*')
        ) {
          continue;
        }
        for (const a of addrs) {
          if (a.family === 'IPv4' && !a.internal && isUsableLanIp(a.address)) {
            bestIp = a.address;
            break;
          }
        }
        if (bestIp !== '127.0.0.1') break;
      }
    }

    const parts = bestIp.split('.');
    return {
      localIp: bestIp,
      subnetPrefix: parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.` : '',
    };
  }

  private async detectDefaultGateway(): Promise<string> {
    if (os.platform() === 'win32') {
      try {
        const { stdout } = await execFileAsync(
          'powershell',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            "(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1).NextHop",
          ],
          { windowsHide: true, timeout: 3500 },
        );
        const gw = stdout.trim();
        if (isUsableLanIp(gw)) return gw;
      } catch {
        // fallback
      }
    }
    const parts = this.localIp.split('.');
    return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.1` : '';
  }

  // Standard SSDP/UPnP multicast discovery — finds Smart TVs, routers, media devices & friendly names!
  private async runUpnpDiscovery(): Promise<void> {
    const now = Date.now();
    if (now - this.lastUpnpScan < 45_000) return;
    this.lastUpnpScan = now;

    await new Promise<void>((resolve) => {
      const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      const locations = new Map<string, { ip: string; server?: string }>();

      const finish = () => {
        try {
          socket.close();
        } catch {
          // ignore
        }
        void Promise.all(
          Array.from(locations.entries()).map(async ([loc, meta]) => {
            const xmlInfo = await fetchUpnpXml(loc);
            this.upnpCache.set(meta.ip, {
              ip: meta.ip,
              friendlyName: xmlInfo.friendlyName,
              manufacturer: xmlInfo.manufacturer,
              modelName: xmlInfo.modelName,
              serverHeader: meta.server,
            });
          }),
        ).finally(() => resolve());
      };

      socket.on('error', () => finish());
      socket.on('message', (msg, rinfo) => {
        const text = msg.toString('utf8');
        const locMatch = text.match(/LOCATION:\s*(\S+)/i);
        const srvMatch = text.match(/SERVER:\s*([^\r\n]+)/i);
        if (locMatch && isUsableLanIp(rinfo.address)) {
          locations.set(locMatch[1].trim(), {
            ip: rinfo.address,
            server: srvMatch?.[1]?.trim(),
          });
        } else if (srvMatch && isUsableLanIp(rinfo.address) && !this.upnpCache.has(rinfo.address)) {
          this.upnpCache.set(rinfo.address, {
            ip: rinfo.address,
            serverHeader: srvMatch[1].trim(),
          });
        }
      });

      socket.bind(0, () => {
        const query = Buffer.from(
          [
            'M-SEARCH * HTTP/1.1',
            'HOST: 239.255.255.250:1900',
            'MAN: "ssdp:discover"',
            'MX: 2',
            'ST: ssdp:all',
            '',
            '',
          ].join('\r\n'),
        );
        socket.send(query, 0, query.length, 1900, '239.255.255.250', () => {});
        setTimeout(finish, 1800);
      });
    });
  }

  // Ping with hostname resolution (`ping -a` on Windows resolves LLMNR + NetBIOS + DNS + RTT!)
  private async pingAndResolve(ip: string): Promise<{
    isOnline: boolean;
    latencyMs: number | null;
    hostname?: string;
  }> {
    if (os.platform() === 'win32') {
      try {
        const { stdout } = await execFileAsync('ping', ['-a', '-n', '1', '-w', '450', ip], {
          windowsHide: true,
          timeout: 2200,
        });
        // Extract resolved hostname from header line: "Pinging HOSTNAME [192.168.1.5]" or Turkish "HOSTNAME [192.168.1.5] yoklanıyor"
        let hostname: string | undefined;
        const bracketMatch = stdout.match(/([^\s\[\]]+)\s+\[\d{1,3}(?:\.\d{1,3}){3}\]/);
        if (bracketMatch && bracketMatch[1] !== ip) {
          hostname = bracketMatch[1].replace(/\.local\.?$/i, '').replace(/\.lan\.?$/i, '');
        }

        // Extract RTT: "time=3ms" / "time<1ms" / Turkish "süre=3ms" / "süre<1ms"
        const rttMatch = stdout.match(/(?:time|süre)\s*([=<])\s*(\d+)\s*ms/i);
        if (rttMatch) {
          const ms = rttMatch[1] === '<' ? 1 : Number(rttMatch[2]);
          return { isOnline: true, latencyMs: ms, hostname };
        }
        return { isOnline: false, latencyMs: null, hostname };
      } catch {
        return { isOnline: false, latencyMs: null };
      }
    }
    return { isOnline: true, latencyMs: null };
  }

  private async lookupNetbiosName(ip: string): Promise<string | undefined> {
    if (os.platform() !== 'win32') return undefined;
    try {
      const { stdout } = await execFileAsync('nbtstat', ['-A', ip], {
        windowsHide: true,
        timeout: 1200,
      });
      for (const line of stdout.split(/\r?\n/)) {
        // Unique computer name has <00> UNIQUE
        const m = line.match(/^\s*([A-Za-z0-9_-]{2,20})\s+<00>\s+UNIQUE/i);
        if (m) return m[1].trim();
      }
    } catch {
      // ignore
    }
    return undefined;
  }

  private async probeDeviceDetails(ip: string): Promise<CachedProbe> {
    const [pingRes, netbiosName, portResults] = await Promise.all([
      this.pingAndResolve(ip),
      this.lookupNetbiosName(ip),
      Promise.all(
        SERVICE_PORTS.map(async (svc) => ({
          svc,
          open: await probePort(ip, svc.port, 300),
        })),
      ),
    ]);

    const openServices: LanServiceInfo[] = portResults
      .filter((r) => r.open)
      .map((r) => ({ port: r.svc.port, name: r.svc.name, description: r.svc.description }));

    let httpTitle: string | undefined;
    if (openServices.some((s) => s.port === 80)) {
      httpTitle = await fetchHttpTitle(ip, 80);
    } else if (openServices.some((s) => s.port === 8080)) {
      httpTitle = await fetchHttpTitle(ip, 8080);
    }

    const entry: CachedProbe = {
      probedAt: Date.now(),
      isOnline: pingRes.isOnline || openServices.length > 0,
      latencyMs: pingRes.latencyMs,
      pingHostname: pingRes.hostname,
      netbiosName,
      openServices,
      httpTitle,
    };
    this.probeCache.set(ip, entry);
    return entry;
  }

  private async resolveReverseDns(ip: string): Promise<string | undefined> {
    if (this.hostnameCache.has(ip)) return this.hostnameCache.get(ip) || undefined;
    try {
      const names = await Promise.race([
        dns.reverse(ip),
        new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 550)),
      ]);
      const clean = names[0]?.replace(/\.local\.?$/i, '').replace(/\.lan\.?$/i, '') || '';
      this.hostnameCache.set(ip, clean);
      return clean || undefined;
    } catch {
      this.hostnameCache.set(ip, '');
      return undefined;
    }
  }

  private inferDeviceKind(
    isGateway: boolean,
    isSelf: boolean,
    macKind: LanDeviceNode['deviceKind'],
    openServices: LanServiceInfo[],
    upnp?: UpnpDiscovery,
  ): LanDeviceNode['deviceKind'] {
    if (isGateway) return 'router';
    if (isSelf) return 'this-pc';
    const ports = new Set(openServices.map((s) => s.port));
    if (ports.has(62078)) return 'phone'; // Apple iPhone / iPad lockdownd!
    if (ports.has(8008) || ports.has(8009) || ports.has(7000)) return 'tv';
    if (ports.has(631) || ports.has(9100)) return 'printer';
    if (ports.has(445) || ports.has(3389) || ports.has(22)) return 'computer';
    if (ports.has(8123) || ports.has(554)) return 'iot';
    const upnpText = `${upnp?.friendlyName || ''} ${upnp?.modelName || ''} ${upnp?.serverHeader || ''}`.toLowerCase();
    if (upnpText.includes('tv') || upnpText.includes('cast') || upnpText.includes('bravia') || upnpText.includes('webos')) return 'tv';
    if (upnpText.includes('printer') || upnpText.includes('laserjet') || upnpText.includes('epson')) return 'printer';
    return macKind;
  }

  private buildActivitySummary(params: {
    isGateway: boolean;
    isSelf: boolean;
    isOnline: boolean;
    latencyMs: number | null;
    openServices: LanServiceInfo[];
    upnp?: UpnpDiscovery;
    httpTitle?: string;
    isPrivateMac: boolean;
  }): string {
    const { isGateway, isSelf, isOnline, latencyMs, openServices, upnp, httpTitle, isPrivateMac } = params;
    const ports = new Set(openServices.map((s) => s.port));
    const parts: string[] = [];

    if (isGateway) {
      parts.push('Tüm cihazların internete çıkış noktası');
      if (httpTitle) parts.push(`Panel: "${httpTitle}"`);
    } else if (isSelf) {
      parts.push('NetCity bu bilgisayarda çalışıyor');
    } else {
      if (ports.has(62078)) parts.push('Apple iPhone / iPad (iOS senkronizasyon servisi açık)');
      else if (ports.has(8008) || ports.has(8009)) parts.push('Akıllı TV / Google Cast yayın alıcısı aktif');
      else if (ports.has(7000)) parts.push('AirPlay medya cihazı aktif');
      else if (ports.has(445) || ports.has(3389)) parts.push('Windows bilgisayar (ağ paylaşımı / uzak masaüstü açık)');
      else if (ports.has(22)) parts.push('Linux / Mac veya SSH sunucusu çalışıyor');
      else if (ports.has(631) || ports.has(9100)) parts.push('Ağ yazıcısı yazdırmaya hazır');
      else if (ports.has(554)) parts.push('IP kamera / video akış cihazı');
      else if (ports.has(8123)) parts.push('Home Assistant akıllı ev sunucusu');
      else if (ports.has(32400)) parts.push('Plex medya sunucusu aktif');
      else if (upnp?.friendlyName) parts.push(`UPnP: ${upnp.friendlyName}`);
      else if (isOnline) {
        parts.push(
          isPrivateMac
            ? 'Aktif mobil cihaz (Wi-Fi gizli MAC açık, yerel servis paylaşmıyor)'
            : 'Ağda aktif (dışa açık yerel servis portu yok)',
        );
      } else {
        parts.push('Uyku modunda veya ping yanıtını engelliyor (ARP önbelleğinde)');
      }
    }

    if (latencyMs !== null) {
      parts.push(`${latencyMs} ms`);
    }
    return parts.join(' · ');
  }

  public async scan(forceProbe = false): Promise<LanDeviceNode[]> {
    const now = Date.now();
    if (!forceProbe && now - this.lastScan < 5000 && this.devices.length > 0) {
      return this.devices;
    }
    this.lastScan = now;

    const gw = await this.detectDefaultGateway();
    if (gw) this.gatewayIp = gw;
    const { localIp, subnetPrefix } = this.detectLocalNetwork(this.gatewayIp);
    this.localIp = localIp;

    // Kick off SSDP/UPnP discovery in background
    void this.runUpnpDiscovery();

    const rawDevices = new Map<string, { ip: string; mac: string; interfaceIp: string }>();

    if (this.gatewayIp) {
      rawDevices.set(this.gatewayIp, { ip: this.gatewayIp, mac: 'Bilinmiyor', interfaceIp: localIp });
    }
    if (localIp !== '127.0.0.1') {
      rawDevices.set(localIp, { ip: localIp, mac: 'Bu Bilgisayar', interfaceIp: localIp });
    }

    try {
      const { stdout } = await execFileAsync('arp', ['-a'], {
        windowsHide: true,
        timeout: 3500,
        maxBuffer: 2 * 1024 * 1024,
      });

      let currentInterface = localIp;
      for (const rawLine of stdout.split(/\r?\n/)) {
        const line = rawLine.trim();
        const ifaceMatch = line.match(/Interface:\s*([\d.]+)/i) || line.match(/Arabirim:\s*([\d.]+)/i);
        if (ifaceMatch) {
          currentInterface = ifaceMatch[1];
          continue;
        }
        const entryMatch = line.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s+([0-9a-fA-F-]{17}|[0-9a-fA-F:]{17})\s+(\S+)/);
        if (!entryMatch) continue;

        const ip = entryMatch[1];
        const mac = entryMatch[2].toUpperCase().replace(/:/g, '-');
        if (!isUsableLanIp(ip) || mac === 'FF-FF-FF-FF-FF-FF') continue;
        if (subnetPrefix && !ip.startsWith(subnetPrefix) && ip !== this.gatewayIp) continue;

        rawDevices.set(ip, { ip, mac, interfaceIp: currentInterface });
      }
    } catch {
      // keep gateway + self
    }

    // Trigger deep probing for any device whose probe cache is missing or >40s old (or forced)
    const ipsToProbe = Array.from(rawDevices.keys()).filter((ip) => {
      if (ip === localIp) return false;
      const cached = this.probeCache.get(ip);
      return forceProbe || !cached || now - cached.probedAt > 40_000;
    });

    if (ipsToProbe.length > 0 && !this.isProbing) {
      this.isProbing = true;
      void Promise.all(
        ipsToProbe.slice(0, 14).map(async (ip) => {
          await Promise.all([this.probeDeviceDetails(ip), this.resolveReverseDns(ip)]);
        }),
      ).finally(() => {
        this.isProbing = false;
      });
    }

    const list: LanDeviceNode[] = [];
    for (const raw of rawDevices.values()) {
      const isGateway = raw.ip === this.gatewayIp;
      const isSelf = raw.ip === localIp;
      const macInfo = lookupMacInfo(raw.mac);
      const probe = this.probeCache.get(raw.ip);
      const upnp = this.upnpCache.get(raw.ip);
      const rdns = this.hostnameCache.get(raw.ip) || undefined;

      const openServices = probe?.openServices || [];
      const deviceKind = this.inferDeviceKind(isGateway, isSelf, macInfo.kind, openServices, upnp);

      const customName =
        this.aliases.get(raw.mac.toUpperCase()) || this.aliases.get(raw.ip.toUpperCase());

      // Best real human-readable hostname from all sources
      const discoveredName =
        probe?.netbiosName ||
        probe?.pingHostname ||
        upnp?.friendlyName ||
        rdns ||
        probe?.httpTitle ||
        undefined;

      const lastOctet = raw.ip.split('.')[3];
      const kindFallback =
        deviceKind === 'router'
          ? 'Modem / Ağ Geçidi'
          : deviceKind === 'this-pc'
            ? os.hostname()
            : deviceKind === 'phone'
              ? openServices.some((s) => s.port === 62078)
                ? `iPhone / iPad (.${lastOctet})`
                : `Telefon / Mobil (.${lastOctet})`
              : deviceKind === 'tv'
                ? `Akıllı TV / Medya (.${lastOctet})`
                : deviceKind === 'printer'
                  ? `Ağ Yazıcısı (.${lastOctet})`
                  : deviceKind === 'computer'
                    ? `Bilgisayar (.${lastOctet})`
                    : deviceKind === 'iot'
                      ? `Akıllı Cihaz (.${lastOctet})`
                      : `Ağ Cihazı (.${lastOctet})`;

      const vendorLabel =
        upnp?.manufacturer ||
        (macInfo.vendor !== 'Bilinmeyen Üretici' ? macInfo.vendor : isGateway ? 'Modem / Yönlendirici' : 'Yerel Ağ Cihazı');

      const displayName =
        customName ||
        (isGateway
          ? upnp?.modelName || probe?.httpTitle || 'Modem / Ağ Geçidi'
          : isSelf
            ? `${os.hostname()} (Bu PC)`
            : discoveredName ||
              (macInfo.vendor !== 'Bilinmeyen Üretici' && !macInfo.isPrivateMac
                ? `${macInfo.vendor} (.${lastOctet})`
                : kindFallback));

      const isOnline = isSelf ? true : probe ? probe.isOnline : true;
      const latencyMs = isSelf ? 0 : probe?.latencyMs ?? null;

      const activitySummary = this.buildActivitySummary({
        isGateway,
        isSelf,
        isOnline,
        latencyMs,
        openServices,
        upnp,
        httpTitle: probe?.httpTitle,
        isPrivateMac: macInfo.isPrivateMac,
      });

      const existing = this.devices.find((d) => d.ip === raw.ip);

      list.push({
        id: `lan-${raw.ip.replace(/\./g, '_')}`,
        ip: raw.ip,
        mac: raw.mac,
        hostname: discoveredName,
        customName,
        vendor: vendorLabel,
        deviceKind,
        displayName: displayName.length > 24 ? `${displayName.slice(0, 22)}…` : displayName,
        interfaceIp: raw.interfaceIp,
        isGateway,
        isSelf,
        isOnline,
        latencyMs,
        openServices,
        upnpInfo: upnp ? [upnp.friendlyName, upnp.modelName, upnp.serverHeader].filter(Boolean).join(' · ') : undefined,
        httpTitle: probe?.httpTitle,
        activitySummary,
        directAppsFromThisPc: existing?.directAppsFromThisPc || [],
        lastSeen: now,
        connectedToGateway: !isGateway,
      });
    }

    list.sort((a, b) => {
      if (a.isGateway !== b.isGateway) return a.isGateway ? -1 : 1;
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.ip.localeCompare(b.ip, undefined, { numeric: true });
    });

    this.devices = list.slice(0, 14);
    return this.devices;
  }
}
