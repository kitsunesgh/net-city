import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { NetworkCollector } from './networkCollector.ts';
import { DiskScanner } from './diskScanner.ts';
import type { CitySnapshot, NetworkAppNode } from '../shared/types.ts';

const PORT = Number(process.env.PORT || 3456);
const app = express();
app.use(cors());
app.use(express.json());

const networkCollector = new NetworkCollector();
const diskScanner = new DiskScanner(os.homedir());

let latestApps: NetworkAppNode[] = [];

function buildSnapshot(): CitySnapshot {
  const disk = diskScanner.getState();
  const throughput = networkCollector.getThroughput();
  const totalConnections = latestApps.reduce((sum, a) => sum + a.connectionCount, 0);
  const externalConnections = latestApps.reduce((sum, a) => sum + a.externalCount, 0);
  const activeAlerts = latestApps.filter((a) => a.hasAlert).length;

  return {
    timestamp: Date.now(),
    mode: 'live',
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    rxBytesPerSec: throughput.rxBytesPerSec,
    txBytesPerSec: throughput.txBytesPerSec,
    totalConnections,
    externalConnections,
    activeAlerts,
    scanPath: disk.scanPath,
    isDiskScanning: disk.isDiskScanning,
    drive: disk.drive,
    apps: latestApps,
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

app.post('/api/trigger-alert', (_req, res) => {
  const target = latestApps.find((a) => !a.hasAlert) || latestApps[0];
  if (target) {
    networkCollector.triggerManualAlert(target.id, target.displayName);
    target.hasAlert = true;
    target.alertReason = 'Test amaçlı bilinmeyen dış sunucu bağlantısı simüle edildi (Port 4444)';
  }
  broadcastSnapshot();
  res.json({ ok: true, targetId: target?.id });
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

// Serve built production frontend if dist exists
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
  // Initial immediate network poll
  latestApps = await networkCollector.poll();
  broadcastSnapshot();

  setInterval(async () => {
    try {
      latestApps = await networkCollector.poll();
      broadcastSnapshot();
    } catch {
      // keep server resilient
    }
  }, 2200);
}

server.listen(PORT, () => {
  console.log(`[NetCity] Canlı telemetri sunucusu http://localhost:${PORT} adresinde hazır.`);
  void startPolling();
});
