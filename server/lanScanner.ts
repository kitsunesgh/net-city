import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import dns from 'node:dns/promises';
import os from 'node:os';
import type { LanDeviceNode } from '../shared/types.ts';

const execFileAsync = promisify(execFile);

// Common real-world MAC OUI prefixes (uppercase XX-XX-XX) for recognizable device vendors
const OUI_VENDORS: Record<string, { vendor: string; kind?: LanDeviceNode['deviceKind'] }> = {
  '00-1A-2B': { vendor: 'Ayecom / Modem', kind: 'router' },
  '00-50-56': { vendor: 'VMware', kind: 'computer' },
  '00-15-5D': { vendor: 'Microsoft Hyper-V', kind: 'computer' },
  '08-00-27': { vendor: 'VirtualBox', kind: 'computer' },
  'B8-27-EB': { vendor: 'Raspberry Pi', kind: 'iot' },
  'DC-A6-32': { vendor: 'Raspberry Pi', kind: 'iot' },
  'E4-5F-01': { vendor: 'Raspberry Pi', kind: 'iot' },
  '28-CF-E9': { vendor: 'Apple', kind: 'phone' },
  '3C-06-30': { vendor: 'Apple', kind: 'phone' },
  'A4-83-E7': { vendor: 'Apple', kind: 'phone' },
  'F0-18-98': { vendor: 'Apple', kind: 'phone' },
  'AC-BC-32': { vendor: 'Apple', kind: 'phone' },
  '14-7D-DA': { vendor: 'Apple', kind: 'phone' },
  '78-7B-8A': { vendor: 'Apple', kind: 'phone' },
  '04-D6-AA': { vendor: 'Samsung', kind: 'phone' },
  '5C-3C-27': { vendor: 'Samsung', kind: 'phone' },
  '84-25-DB': { vendor: 'Samsung', kind: 'phone' },
  'C0-BD-D1': { vendor: 'Samsung', kind: 'phone' },
  'A8-7C-01': { vendor: 'Samsung', kind: 'phone' },
  'CC-07-AB': { vendor: 'Samsung', kind: 'phone' },
  '64-CC-2E': { vendor: 'Xiaomi', kind: 'phone' },
  '28-6C-07': { vendor: 'Xiaomi', kind: 'phone' },
  '50-64-2B': { vendor: 'Xiaomi', kind: 'phone' },
  'F8-A4-5F': { vendor: 'Xiaomi', kind: 'phone' },
  '00-E0-4C': { vendor: 'Realtek', kind: 'computer' },
  '70-85-C2': { vendor: 'ASRock / PC', kind: 'computer' },
  'D8-BB-C1': { vendor: 'Micro-Star (MSI)', kind: 'computer' },
  '04-D4-C4': { vendor: 'ASUS', kind: 'computer' },
  '1C-87-2C': { vendor: 'ASUS', kind: 'router' },
  '2C-FD-A1': { vendor: 'ASUS', kind: 'computer' },
  '50-C7-BF': { vendor: 'TP-Link', kind: 'router' },
  '98-DA-C4': { vendor: 'TP-Link', kind: 'router' },
  'C0-25-E9': { vendor: 'TP-Link', kind: 'router' },
  'E8-48-B8': { vendor: 'TP-Link', kind: 'router' },
  'B0-BE-76': { vendor: 'TP-Link', kind: 'router' },
  '14-CC-20': { vendor: 'TP-Link', kind: 'router' },
  '10-FE-ED': { vendor: 'TP-Link', kind: 'router' },
  '00-1E-58': { vendor: 'D-Link', kind: 'router' },
  'C4-E9-84': { vendor: 'TP-Link', kind: 'router' },
  '00-1B-21': { vendor: 'Intel', kind: 'computer' },
  '34-13-E8': { vendor: 'Intel', kind: 'computer' },
  '48-51-B7': { vendor: 'Intel', kind: 'computer' },
  'A4-4C-C8': { vendor: 'Dell', kind: 'computer' },
  'F0-1F-AF': { vendor: 'Dell', kind: 'computer' },
  '9C-B6-D0': { vendor: 'Rivet / Killer NIC', kind: 'computer' },
  '00-24-D7': { vendor: 'Intel Wi-Fi', kind: 'computer' },
  '00-18-E7': { vendor: 'Cameo / Zyxel', kind: 'router' },
  'CC-5D-4E': { vendor: 'Zyxel', kind: 'router' },
  '50-67-F0': { vendor: 'Zyxel', kind: 'router' },
  'FC-EC-DA': { vendor: 'Ubiquiti', kind: 'router' },
  '44-D9-E7': { vendor: 'Ubiquiti', kind: 'router' },
  '24-0A-C4': { vendor: 'Espressif (Akıllı Cihaz)', kind: 'iot' },
  '30-AE-A4': { vendor: 'Espressif (Akıllı Cihaz)', kind: 'iot' },
  'A4-CF-12': { vendor: 'Espressif (Akıllı Cihaz)', kind: 'iot' },
  '00-04-4B': { vendor: 'NVIDIA', kind: 'iot' },
  '7C-BB-8A': { vendor: 'Nintendo', kind: 'iot' },
  '00-D9-D1': { vendor: 'Sony PlayStation', kind: 'iot' },
  '28-3F-69': { vendor: 'Sony', kind: 'iot' },
  '70-2E-D9': { vendor: 'Huawei / Modem', kind: 'router' },
  '00-E0-FC': { vendor: 'Huawei', kind: 'router' },
  'E4-68-A3': { vendor: 'Huawei', kind: 'phone' },
  'D4-6A-6A': { vendor: 'Huawei / Superonline', kind: 'router' },
  '48-DB-50': { vendor: 'Huawei', kind: 'router' },
  'B4-2E-99': { vendor: 'GIGA-BYTE', kind: 'computer' },
  '18-C0-4D': { vendor: 'GIGA-BYTE', kind: 'computer' },
};

function lookupMacInfo(mac: string): { vendor: string; kind: LanDeviceNode['deviceKind'] } {
  const norm = mac.toUpperCase().replace(/:/g, '-');
  const prefix = norm.slice(0, 8);
  const found = OUI_VENDORS[prefix];
  if (found) {
    return { vendor: found.vendor, kind: found.kind || 'device' };
  }
  // Check locally administered bit (2nd hex digit 2, 6, A, E -> randomized mobile MAC!)
  const secondChar = norm[1];
  if (secondChar === '2' || secondChar === '6' || secondChar === 'A' || secondChar === 'E') {
    return { vendor: 'Mobil / Gizli MAC', kind: 'phone' };
  }
  return { vendor: 'Yerel Ağ Cihazı', kind: 'device' };
}

function isUsableLanIp(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return false;
  // Filter multicast (224-239), broadcast (255), loopback (127), link-local (169.254), 0.0.0.0
  if (parts[0] === 0 || parts[0] === 127 || parts[0] >= 224) return false;
  if (parts[0] === 169 && parts[1] === 254) return false;
  if (parts[3] === 255 || parts[3] === 0) return false;
  return true;
}

export class LanScanner {
  private localIp = '127.0.0.1';
  private gatewayIp = '';
  private devices: LanDeviceNode[] = [];
  private hostnameCache = new Map<string, string>();
  private lastScan = 0;

  public getState(): { localIp: string; gatewayIp: string; devices: LanDeviceNode[] } {
    return {
      localIp: this.localIp,
      gatewayIp: this.gatewayIp,
      devices: this.devices,
    };
  }

  private detectLocalNetwork(gatewayIp?: string): { localIp: string; subnetPrefix: string } {
    const nets = os.networkInterfaces();
    const gwPrefix =
      gatewayIp && gatewayIp.split('.').length === 4
        ? `${gatewayIp.split('.').slice(0, 3).join('.')}.`
        : '';

    let bestIp = '127.0.0.1';

    // 1. Prefer the interface on the exact same subnet as the default gateway (avoids 192.168.137.1 hotspot/ICS)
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

    // 2. Fallback: first physical non-virtual IPv4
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

    // 3. Last fallback
    if (bestIp === '127.0.0.1') {
      for (const addrs of Object.values(nets)) {
        if (!addrs) continue;
        for (const a of addrs) {
          if (a.family === 'IPv4' && !a.internal && isUsableLanIp(a.address)) {
            bestIp = a.address;
            break;
          }
        }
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
        // Fallback below
      }
    }
    const parts = this.localIp.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.1`;
    }
    return '';
  }

  private async resolveHostname(ip: string): Promise<string | undefined> {
    if (this.hostnameCache.has(ip)) {
      return this.hostnameCache.get(ip) || undefined;
    }
    try {
      const names = await Promise.race([
        dns.reverse(ip),
        new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 650)),
      ]);
      const clean = names[0]?.replace(/\.local\.?$/i, '').replace(/\.lan\.?$/i, '') || '';
      this.hostnameCache.set(ip, clean);
      return clean || undefined;
    } catch {
      this.hostnameCache.set(ip, '');
      return undefined;
    }
  }

  public async scan(): Promise<LanDeviceNode[]> {
    const now = Date.now();
    if (now - this.lastScan < 6000 && this.devices.length > 0) {
      return this.devices;
    }
    this.lastScan = now;

    const gw = await this.detectDefaultGateway();
    if (gw) this.gatewayIp = gw;
    const { localIp, subnetPrefix } = this.detectLocalNetwork(this.gatewayIp);
    this.localIp = localIp;

    const found = new Map<string, LanDeviceNode>();

    // Always add the Router / Modem gateway first if known
    if (this.gatewayIp) {
      found.set(this.gatewayIp, {
        id: `lan-${this.gatewayIp.replace(/\./g, '_')}`,
        ip: this.gatewayIp,
        mac: 'Bilinmiyor',
        vendor: 'Modem / Yönlendirici',
        deviceKind: 'router',
        displayName: 'Modem / Ağ Geçidi',
        interfaceIp: localIp,
        isGateway: true,
        isSelf: false,
        isStatic: false,
        connectedToGateway: false,
      });
    }

    // Add this PC
    if (localIp !== '127.0.0.1') {
      found.set(localIp, {
        id: `lan-${localIp.replace(/\./g, '_')}`,
        ip: localIp,
        mac: 'Bu Bilgisayar',
        hostname: os.hostname(),
        vendor: os.hostname(),
        deviceKind: 'this-pc',
        displayName: `Bu Bilgisayar (${os.hostname()})`,
        interfaceIp: localIp,
        isGateway: false,
        isSelf: true,
        isStatic: false,
        connectedToGateway: true,
      });
    }

    // Parse ARP table for real connected devices on the LAN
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

        // Match IPv4 + MAC + type (Windows: 192.168.1.1   aa-bb-cc-dd-ee-ff   dynamic)
        const entryMatch = line.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s+([0-9a-fA-F-]{17}|[0-9a-fA-F:]{17})\s+(\S+)/);
        if (!entryMatch) continue;

        const ip = entryMatch[1];
        const mac = entryMatch[2].toUpperCase().replace(/:/g, '-');
        const typeStr = entryMatch[3].toLowerCase();

        if (!isUsableLanIp(ip) || mac === 'FF-FF-FF-FF-FF-FF') continue;
        // Prefer devices on the primary subnet (or the gateway)
        if (subnetPrefix && !ip.startsWith(subnetPrefix) && ip !== this.gatewayIp) continue;

        const macInfo = lookupMacInfo(mac);
        const isGateway = ip === this.gatewayIp;
        const isSelf = ip === localIp;
        const isStatic = typeStr.includes('stat');

        const existing = found.get(ip);
        if (existing) {
          existing.mac = mac;
          if (isGateway) {
            existing.vendor = macInfo.vendor !== 'Yerel Ağ Cihazı' ? `${macInfo.vendor} Modem` : 'Modem / Yönlendirici';
          }
          continue;
        }

        const lastOctet = ip.split('.')[3];
        const kindLabel =
          macInfo.kind === 'phone'
            ? 'Mobil Cihaz'
            : macInfo.kind === 'computer'
              ? 'Bilgisayar'
              : macInfo.kind === 'iot'
                ? 'Akıllı Cihaz'
                : 'Ağ Cihazı';

        const displayName =
          macInfo.vendor !== 'Yerel Ağ Cihazı' && macInfo.vendor !== 'Mobil / Gizli MAC'
            ? `${macInfo.vendor} (.${lastOctet})`
            : `${kindLabel} (.${lastOctet})`;

        found.set(ip, {
          id: `lan-${ip.replace(/\./g, '_')}`,
          ip,
          mac,
          vendor: macInfo.vendor,
          deviceKind: isGateway ? 'router' : isSelf ? 'this-pc' : macInfo.kind,
          displayName,
          interfaceIp: currentInterface,
          isGateway,
          isSelf,
          isStatic,
          connectedToGateway: !isGateway,
        });
      }
    } catch {
      // Keep gateway + self if arp fails
    }

    // Opportunistically resolve hostnames for discovered LAN devices in parallel
    const list = Array.from(found.values());
    await Promise.all(
      list.slice(0, 14).map(async (dev) => {
        if (dev.isSelf) return;
        const host = await this.resolveHostname(dev.ip);
        if (host) {
          dev.hostname = host;
          if (!dev.isGateway) {
            dev.displayName = host.length > 20 ? `${host.slice(0, 18)}…` : host;
          }
        }
      }),
    );

    // Order: Router first, This PC second, then other LAN devices by IP
    list.sort((a, b) => {
      if (a.isGateway !== b.isGateway) return a.isGateway ? -1 : 1;
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return a.ip.localeCompare(b.ip, undefined, { numeric: true });
    });

    this.devices = list.slice(0, 14);
    return this.devices;
  }
}
