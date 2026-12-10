import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { NetworkCollector } from './networkCollector.ts';
import { DiskScanner } from './diskScanner.ts';
import { LanScanner } from './lanScanner.ts';
import type { CitySnapshot, NetworkAppNode } from '../shared/types.ts';

const PORT = Number(process.env.PORT || 3456);
const app = express();
app.use(cors());
app.use(express.json());

const networkCollector = new NetworkCollector();
const diskScanner = new DiskScanner(os.homedir());
const lanScanner = new LanScanner();

let latestApps: NetworkAppNode[] = [];

function buildSnapshot(): CitySnapshot {
  const disk = diskScanner.getState();
  const lan = lanScanner.getState();
  const throughput = networkCollector.getThroughput();
  const totalConnections = latestApps.reduce((sum, a) => sum + a.connectionCount, 0);
  const externalConnections = latestApps.reduce((sum, a) => sum + a.externalCount, 0);
  const activeAlerts = latestApps.filter((a) => a.hasAlert).length;

  return {
    timestamp: Date.now(),
    hostname: os.hostname(),
    localIp: lan.localIp,
    gatewayIp: lan.gatewayIp,
    platform: `${os.platform()} ${os.release()}`,
    rxBytesPerSec: throughput.rxBytesPerSec,
    txBytesPerSec: throughput.txBytesPerSec,
    totalConnections,
    externalConnections,
    activeAlerts,
    scanPath: disk.scanPath,
    isDiskScanning: disk.isDiskScanning,
    isLanProbing: lan.isLanProbing,
    drive: disk.drive,
    apps: latestApps,
    lanDevices: lan.devices,
    folders: disk.folders,
    events: networkCollector.getEvents(),
  };
}

app.get('/api/snapshot', (_req, res) => {
  res.json(buildSnapshot());
});

app.post('/api/trust', (req, res) => {
  const appId = String(req.body?.appId || '');
  if (!appId) {
    res.status(400).json({ error: 'appId gerekli' });
    return;
  }
  networkCollector.trustApp(appId);
  broadcastSnapshot();
  res.json({ ok: true });
});

app.post('/api/scan-path', async (req, res) => {
  const nextPath = String(req.body?.path || '').trim();
  if (!nextPath) {
    res.status(400).json({ error: 'Geçerli bir klasör yolu girin' });
    return;
  }
  const ok = await diskScanner.setScanPath(nextPath);
  if (!ok) {
    res.status(400).json({ error: 'Klasör bulunamadı veya erişilemedi' });
    return;
  }
  broadcastSnapshot();
  res.json({ ok: true });
});

app.post('/api/rescan-lan', async (_req, res) => {
  await lanScanner.scan(true);
  lanScanner.attachDirectPcApps(latestApps);
  broadcastSnapshot();
  res.json({ ok: true });
});

app.post('/api/device-alias', async (req, res) => {
  const key = String(req.body?.key || '').trim();
  const name = String(req.body?.name || '').trim();
  if (!key) {
    res.status(400).json({ error: 'Cihaz anahtarı gerekli' });
    return;
  }
  await lanScanner.setDeviceAlias(key, name);
  broadcastSnapshot();
  res.json({ ok: true });
});

const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcastSnapshot(): void {
  const payload = JSON.stringify(buildSnapshot());
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify(buildSnapshot()));
});

async function startPolling(): Promise<void> {
  void diskScanner.startScan();
  await Promise.all([lanScanner.scan(true), networkCollector.poll().then((a) => (latestApps = a))]);
  lanScanner.attachDirectPcApps(latestApps);
  broadcastSnapshot();

  setInterval(async () => {
    try {
      const [apps] = await Promise.all([networkCollector.poll(), lanScanner.scan(false)]);
      latestApps = apps;
      lanScanner.attachDirectPcApps(latestApps);
      broadcastSnapshot();
    } catch {
      // stay resilient
    }
  }, 2500);
}

server.listen(PORT, () => {
  console.log(`[NetCity] Canlı ağ & cihaz sunucusu http://localhost:${PORT} adresinde hazır.`);
  void startPolling();
});
