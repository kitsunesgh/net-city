import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Building2,
  Compass,
  FolderSearch,
  HardDrive,
  Laptop,
  RefreshCw,
  RotateCcw,
  Router,
  ShieldCheck,
  Smartphone,
  Tag,
  Wifi,
  X,
} from 'lucide-react';
import type {
  CitySnapshot,
  CityTheme,
  DistrictType,
  LanDeviceNode,
  NetworkAppNode,
  StorageFolderNode,
} from '../shared/types.ts';
import { CityEngine, type HoverInfo } from './city/CityEngine.ts';
import { CATEGORY_STYLES, CITY_THEMES } from './city/themes.ts';
import { formatBytes, formatSpeed } from './utils/format.ts';

type DirTab = 'lan' | 'apps' | 'storage';

export default function App() {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CityEngine | null>(null);

  const [wsConnected, setWsConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<CitySnapshot | null>(null);
  const [theme, setTheme] = useState<CityTheme>('daylight');
  const [showLabels, setShowLabels] = useState(true);
  const [dirTab, setDirTab] = useState<DirTab>('lan');

  const [selected, setSelected] = useState<{ id: string; district: DistrictType } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [scanInput, setScanInput] = useState('');
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  // Initialize Three.js realistic miniature city
  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new CityEngine(canvasRef.current, {
      onSelect: (buildingId, district) => {
        if (buildingId && district) {
          setSelected({ id: buildingId, district });
        } else {
          setSelected(null);
        }
      },
      onHover: (info) => setHoverInfo(info),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (snapshot) {
      engineRef.current?.updateSnapshot(snapshot);
    }
  }, [snapshot]);

  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    engineRef.current?.setShowLabels(showLabels);
  }, [showLabels]);

  // Connect strictly to real live local backend WebSocket
  useEffect(() => {
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${proto}://${window.location.host}/ws`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (!cancelled) setWsConnected(true);
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data) as CitySnapshot;
          if (!cancelled) {
            setSnapshot(data);
            setScanInput((prev) => (prev ? prev : data.scanPath));
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (!cancelled) {
          setWsConnected(false);
          retryTimer = window.setTimeout(connect, 2200);
        }
      };

      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);

  const selectedData = useMemo(() => {
    if (!selected || !snapshot) return null;
    if (selected.district === 'apps') {
      const app = snapshot.apps.find((a) => a.id === selected.id);
      return app ? { district: 'apps' as const, app } : null;
    }
    if (selected.district === 'lan') {
      const dev = snapshot.lanDevices.find((d) => d.id === selected.id);
      return dev ? { district: 'lan' as const, dev } : null;
    }
    const folder = snapshot.folders.find((f) => f.id === selected.id);
    return folder ? { district: 'storage' as const, folder } : null;
  }, [selected, snapshot]);

  const hoveredData = useMemo(() => {
    if (!hoverInfo || !snapshot) return null;
    if (hoverInfo.district === 'apps') {
      const app = snapshot.apps.find((a) => a.id === hoverInfo.buildingId);
      return app ? { district: 'apps' as const, app } : null;
    }
    if (hoverInfo.district === 'lan') {
      const dev = snapshot.lanDevices.find((d) => d.id === hoverInfo.buildingId);
      return dev ? { district: 'lan' as const, dev } : null;
    }
    const folder = snapshot.folders.find((f) => f.id === hoverInfo.buildingId);
    return folder ? { district: 'storage' as const, folder } : null;
  }, [hoverInfo, snapshot]);

  const focusItem = (id: string, district: DistrictType) => {
    setSelected({ id, district });
    engineRef.current?.focusBuilding(id);
  };

  const handleTrustApp = async (appId: string) => {
    try {
      await fetch('/api/trust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId }),
      });
    } catch {
      // ignore
    }
  };

  const handleRescanLan = async () => {
    try {
      await fetch('/api/rescan-lan', { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const handleScanPathSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    setScanMsg('Taranıyor…');
    try {
      const res = await fetch('/api/scan-path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: scanInput.trim() }),
      });
      setScanMsg(res.ok ? 'Güncellendi' : 'Klasör bulunamadı');
    } catch {
      setScanMsg('Sunucu hatası');
    }
    window.setTimeout(() => setScanMsg(null), 2400);
  };

  const isNight = CITY_THEMES[theme].isNight;
  const driveUsedPct = snapshot
    ? Math.round((snapshot.drive.usedBytes / Math.max(1, snapshot.drive.totalBytes)) * 100)
    : 0;

  return (
    <div className={`app-root ${isNight ? 'theme-night' : ''}`}>
      <div ref={canvasRef} className="canvas-host" />

      {!snapshot && (
        <div className="card loading-pill">
          <RefreshCw size={16} />
          Gerçek ağ cihazları, uygulamalar ve disk verisi okunuyor…
        </div>
      )}

      {/* LEFT COLUMN: Brand, Controls & Easy-to-Read Directory */}
      <aside className="hud-left-col">
        <div className="card brand-card">
          <div className="brand-left">
            <div className="brand-mark">
              <Building2 size={18} />
            </div>
            <div>
              <div className="brand-title">
                NetCity
                <span className={`status-dot ${wsConnected ? '' : 'offline'}`} />
              </div>
              <div className="brand-sub">
                {snapshot
                  ? `${snapshot.hostname} · ${snapshot.localIp}`
                  : 'Canlı yerel ağ bağlantısı bekleniyor'}
              </div>
            </div>
          </div>
          <button
            className="btn"
            onClick={() => engineRef.current?.resetCamera()}
            title="Kamerayı sıfırla"
          >
            <RotateCcw size={14} />
          </button>
        </div>

        <div className="card toolbar-card">
          <div className="seg">
            {(['daylight', 'golden-hour', 'evening'] as CityTheme[]).map((t) => (
              <button
                key={t}
                className={`btn ${theme === t ? 'active' : ''}`}
                onClick={() => setTheme(t)}
              >
                {CITY_THEMES[t].label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 2 }}>
            <button
              className={`btn ${showLabels ? 'active' : ''}`}
              onClick={() => setShowLabels((v) => !v)}
              title="Bina üzerindeki isim tabelalarını aç/kapat"
            >
              <Tag size={13} />
              İsimler
            </button>
            <button
              className="btn"
              onClick={handleRescanLan}
              title="Yerel ağdaki cihazları yeniden tara"
            >
              <RefreshCw size={13} />
            </button>
          </div>
        </div>

        {/* Interactive Directory: Makes it effortless to understand what's on the city map */}
        <div className="card directory-card">
          <div className="tab-row">
            <button
              className={`tab-btn ${dirTab === 'lan' ? 'active' : ''}`}
              onClick={() => setDirTab('lan')}
            >
              <Wifi size={12} />
              Cihazlar ({snapshot?.lanDevices.length ?? 0})
            </button>
            <button
              className={`tab-btn ${dirTab === 'apps' ? 'active' : ''}`}
              onClick={() => setDirTab('apps')}
            >
              <AppWindow size={12} />
              Uygulama ({snapshot?.apps.length ?? 0})
            </button>
            <button
              className={`tab-btn ${dirTab === 'storage' ? 'active' : ''}`}
              onClick={() => setDirTab('storage')}
            >
              <HardDrive size={12} />
              Disk ({snapshot?.folders.length ?? 0})
            </button>
          </div>

          {dirTab === 'lan' && (
            <>
              <div className="dir-hint">
                Modemine (<strong>{snapshot?.gatewayIp || '—'}</strong>) bağlı gerçek yerel ağ
                cihazları. Birine tıkla, şehrin üzerinde gör.
              </div>
              <div className="dir-list">
                {snapshot?.lanDevices.map((dev) => (
                  <button
                    key={dev.id}
                    className={`dir-item ${selected?.id === dev.id ? 'selected' : ''}`}
                    onClick={() => focusItem(dev.id, 'lan')}
                  >
                    <span
                      className="swatch"
                      style={{
                        background: dev.isGateway
                          ? '#dc2626'
                          : dev.isSelf
                            ? '#2563eb'
                            : '#16a34a',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="dir-title">
                        <span>{dev.displayName}</span>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {dev.ip}
                        </span>
                      </div>
                      <div className="dir-sub">
                        {dev.isGateway
                          ? 'Tüm yerel cihazlar ve internet trafiği buradan geçer'
                          : dev.isSelf
                            ? `Bu bilgisayar · Modem (${snapshot.gatewayIp}) üzerinden bağlı`
                            : `${dev.vendor} → Modem (${snapshot.gatewayIp})`}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {dirTab === 'apps' && (
            <>
              <div className="dir-hint">
                Bu bilgisayarda internete bağlanan programlar ve bağlandıkları gerçek servisler:
              </div>
              <div className="dir-list">
                {snapshot?.apps.map((app) => (
                  <button
                    key={app.id}
                    className={`dir-item ${selected?.id === app.id ? 'selected' : ''}`}
                    onClick={() => focusItem(app.id, 'apps')}
                  >
                    <span
                      className="swatch"
                      style={{
                        background: app.hasAlert
                          ? '#dc2626'
                          : CATEGORY_STYLES[app.category].accentHex,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="dir-title">
                        <span>{app.displayName}</span>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {app.connectionCount} bağl.
                        </span>
                      </div>
                      <div className="dir-sub">
                        → {app.connectedServices.slice(0, 3).join(', ') || 'Yerel bağlantı'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {dirTab === 'storage' && (
            <>
              <div className="dir-hint">
                Köprünün sağ tarafındaki depo binaları. Boyları klasör boyutuna göre değişir:
              </div>
              <div className="dir-list">
                {snapshot?.folders.map((folder) => (
                  <button
                    key={folder.id}
                    className={`dir-item ${selected?.id === folder.id ? 'selected' : ''}`}
                    onClick={() => focusItem(folder.id, 'storage')}
                  >
                    <span className="swatch" style={{ background: '#b45309' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="dir-title">
                        <span>{folder.name}</span>
                        <span className="mono" style={{ fontSize: 11, fontWeight: 600 }}>
                          {formatBytes(folder.sizeBytes)}
                        </span>
                      </div>
                      <div className="dir-sub">
                        {folder.fileCount.toLocaleString('tr-TR')} dosya · %{folder.sharePercent}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </aside>

      {/* RIGHT COLUMN: Live Stats + Explanatory Building Inspector + Disk Path */}
      <div className="hud-right-col">
        {snapshot && (
          <div className="metrics-row">
            <div className="card metric-chip">
              <ArrowDown size={14} color="#2563eb" />
              <div>
                <div className="metric-label">İndirme</div>
                <div className="metric-val">{formatSpeed(snapshot.rxBytesPerSec)}</div>
              </div>
            </div>

            <div className="card metric-chip">
              <ArrowUp size={14} color="#0d9488" />
              <div>
                <div className="metric-label">Yükleme</div>
                <div className="metric-val">{formatSpeed(snapshot.txBytesPerSec)}</div>
              </div>
            </div>

            <div className="card metric-chip">
              <Wifi size={14} color="#16a34a" />
              <div>
                <div className="metric-label">Ağdaki Cihaz</div>
                <div className="metric-val">{snapshot.lanDevices.length}</div>
              </div>
            </div>

            <div className="card metric-chip">
              <HardDrive size={14} color="#b45309" />
              <div>
                <div className="metric-label">Disk ({snapshot.drive.rootPath})</div>
                <div className="metric-val">
                  %{driveUsedPct} · {formatBytes(snapshot.drive.freeBytes)} boş
                </div>
              </div>
            </div>
          </div>
        )}

        {selectedData && snapshot && (
          <aside className="card inspector-card">
            {selectedData.district === 'apps' && (
              <AppInspector
                app={selectedData.app}
                gatewayIp={snapshot.gatewayIp}
                onClose={() => {
                  setSelected(null);
                  engineRef.current?.setSelected(null);
                }}
                onFocus={() => engineRef.current?.focusBuilding(selectedData.app.id)}
                onTrust={() => handleTrustApp(selectedData.app.id)}
              />
            )}

            {selectedData.district === 'lan' && (
              <LanDeviceInspector
                device={selectedData.dev}
                allDevices={snapshot.lanDevices}
                gatewayIp={snapshot.gatewayIp}
                onClose={() => {
                  setSelected(null);
                  engineRef.current?.setSelected(null);
                }}
                onFocus={() => engineRef.current?.focusBuilding(selectedData.dev.id)}
                onSelectDevice={(id) => focusItem(id, 'lan')}
              />
            )}

            {selectedData.district === 'storage' && (
              <StorageInspector
                folder={selectedData.folder}
                onClose={() => {
                  setSelected(null);
                  engineRef.current?.setSelected(null);
                }}
                onFocus={() => engineRef.current?.focusBuilding(selectedData.folder.id)}
              />
            )}
          </aside>
        )}

        {snapshot && (
          <form className="card disk-bar" onSubmit={handleScanPathSubmit}>
            <FolderSearch size={14} color="#b45309" />
            <input
              className="path-input"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Taranacak klasör yolu..."
            />
            <button type="submit" className="btn active">
              {snapshot.isDiskScanning ? 'Taranıyor…' : 'Tara'}
            </button>
            {scanMsg && <span style={{ fontSize: 11, color: 'var(--accent)' }}>{scanMsg}</span>}
          </form>
        )}
      </div>

      {/* CLEAN HOVER TOOLTIP */}
      {hoverInfo && hoveredData && (
        <div
          className="hover-tip"
          style={{
            left: Math.min(window.innerWidth - 270, hoverInfo.screenX),
            top: Math.max(56, Math.min(window.innerHeight - 60, hoverInfo.screenY)),
          }}
        >
          {hoveredData.district === 'apps' && (
            <>
              <div className="hover-tip-title">{hoveredData.app.displayName}</div>
              <div className="hover-tip-sub">
                {hoveredData.app.connectionCount} aktif bağlantı →{' '}
                {hoveredData.app.connectedServices.slice(0, 2).join(', ') || 'Yerel'}
              </div>
            </>
          )}
          {hoveredData.district === 'lan' && (
            <>
              <div className="hover-tip-title">{hoveredData.dev.displayName}</div>
              <div className="hover-tip-sub">
                IP: {hoveredData.dev.ip} · {hoveredData.dev.vendor}
              </div>
            </>
          )}
          {hoveredData.district === 'storage' && (
            <>
              <div className="hover-tip-title">{hoveredData.folder.name}</div>
              <div className="hover-tip-sub">
                {formatBytes(hoveredData.folder.sizeBytes)} ·{' '}
                {hoveredData.folder.fileCount.toLocaleString('tr-TR')} dosya
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function AppInspector({
  app,
  gatewayIp,
  onClose,
  onFocus,
  onTrust,
}: {
  app: NetworkAppNode;
  gatewayIp: string;
  onClose: () => void;
  onFocus: () => void;
  onTrust: () => void;
}) {
  return (
    <>
      <div className="insp-head">
        <div>
          <div className="insp-title">{app.displayName}</div>
          <div className="insp-meta mono">
            {app.name} · PID {app.pids.slice(0, 3).join(', ')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 2 }}>
          <button className="btn" onClick={onFocus} title="Binaya odaklan">
            <Compass size={14} />
          </button>
          <button className="btn" onClick={onClose} title="Kapat">
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Crystal-clear Turkish Connection Chain */}
      <div className="chain-box">
        <div className="chain-title">Nereye Bağlı?</div>
        <div className="chain-flow">
          <span className="chain-node">{app.displayName}</span>
          <ArrowRight size={13} color="var(--text-muted)" />
          <span className="chain-node">Modem ({gatewayIp || 'Ağ Geçidi'})</span>
          <ArrowRight size={13} color="var(--text-muted)" />
          <span className="chain-node" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
            {app.connectedServices.slice(0, 2).join(', ') || 'Yerel Ağ'}
          </span>
        </div>
        <div className="chain-desc">
          Bu uygulama şu an <strong>{app.connectionCount}</strong> aktif soket üzerinden{' '}
          <strong>{app.externalCount}</strong> dış sunucuya bağlı.
        </div>
      </div>

      {app.hasAlert && (
        <div className="alert-box">
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
            <AlertTriangle size={14} />
            Yeni / Olağandışı Bağlantı Uyarısı
          </div>
          <div style={{ marginTop: 3 }}>{app.alertReason}</div>
          <button className="trust-btn" onClick={onTrust}>
            <ShieldCheck size={14} />
            Güvenilir İşaretle
          </button>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-cell">
          <div className="metric-label">Aktif Bağlantı</div>
          <div className="metric-val">{app.connectionCount}</div>
        </div>
        <div className="stat-cell">
          <div className="metric-label">Tahmini Hız</div>
          <div className="metric-val">{app.estimatedTrafficKbps.toFixed(1)} KB/s</div>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <div className="chain-title">Bağlı Sunucular ({app.endpoints.length})</div>
        <div className="ep-list">
          {app.endpoints.map((ep, idx) => (
            <div key={`${ep.ip}-${ep.port}-${idx}`} className="ep-row">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{ep.serviceName}</div>
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  {ep.ip}:{ep.port}
                </div>
              </div>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', flexShrink: 0 }}>
                {ep.protocol} · {ep.isExternal ? 'Dış' : 'Yerel'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function LanDeviceInspector({
  device,
  allDevices,
  gatewayIp,
  onClose,
  onFocus,
  onSelectDevice,
}: {
  device: LanDeviceNode;
  allDevices: LanDeviceNode[];
  gatewayIp: string;
  onClose: () => void;
  onFocus: () => void;
  onSelectDevice: (id: string) => void;
}) {
  const Icon = device.isGateway
    ? Router
    : device.isSelf
      ? Laptop
      : device.deviceKind === 'phone'
        ? Smartphone
        : Wifi;

  const attachedDevices = allDevices.filter((d) => !d.isGateway);

  return (
    <>
      <div className="insp-head">
        <div>
          <div className="insp-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Icon size={16} color={device.isGateway ? '#dc2626' : '#16a34a'} />
            {device.displayName}
          </div>
          <div className="insp-meta mono">{device.ip}</div>
        </div>
        <div style={{ display: 'flex', gap: 2 }}>
          <button className="btn" onClick={onFocus} title="Odaklan">
            <Compass size={14} />
          </button>
          <button className="btn" onClick={onClose} title="Kapat">
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="chain-box">
        <div className="chain-title">Ağ Bağlantısı</div>
        {device.isGateway ? (
          <div className="chain-desc" style={{ marginTop: 0 }}>
            Bu kule ev/ofis ağındaki <strong>Modem / Yönlendirici</strong>. Yerel ağdaki{' '}
            <strong>{attachedDevices.length} cihaz</strong> ve bu bilgisayardaki tüm uygulamalar
            internete bu merkez üzerinden çıkar.
          </div>
        ) : (
          <>
            <div className="chain-flow">
              <span className="chain-node">{device.displayName}</span>
              <ArrowRight size={13} color="var(--text-muted)" />
              <span className="chain-node">Modem ({gatewayIp})</span>
              <ArrowRight size={13} color="var(--text-muted)" />
              <span className="chain-node">İnternet</span>
            </div>
            <div className="chain-desc">
              {device.isSelf
                ? 'Şu an NetCity’nin çalıştığı bilgisayar. Üst mahalledeki tüm uygulama binaları bu bilgisayara aittir.'
                : 'Aynı Wi-Fi / yerel ağ üzerinde keşfedilen cihaz (ARP tablosundan canlı okundu).'}
            </div>
          </>
        )}
      </div>

      <div className="stat-grid">
        <div className="stat-cell">
          <div className="metric-label">IP Adresi</div>
          <div className="metric-val">{device.ip}</div>
        </div>
        <div className="stat-cell">
          <div className="metric-label">Üretici / Tip</div>
          <div className="metric-val" style={{ fontSize: 12 }}>
            {device.vendor}
          </div>
        </div>
        <div className="stat-cell" style={{ gridColumn: 'span 2' }}>
          <div className="metric-label">MAC Adresi</div>
          <div className="metric-val">{device.mac}</div>
        </div>
      </div>

      {device.isGateway && attachedDevices.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="chain-title">Bu Modeme Bağlı Cihazlar ({attachedDevices.length})</div>
          <div className="ep-list">
            {attachedDevices.map((d) => (
              <button
                key={d.id}
                className="dir-item"
                onClick={() => onSelectDevice(d.id)}
              >
                <span className="swatch" style={{ background: d.isSelf ? '#2563eb' : '#16a34a' }} />
                <div style={{ flex: 1 }}>
                  <div className="dir-title">
                    <span>{d.displayName}</span>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {d.ip}
                    </span>
                  </div>
                  <div className="dir-sub">{d.vendor}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function StorageInspector({
  folder,
  onClose,
  onFocus,
}: {
  folder: StorageFolderNode;
  onClose: () => void;
  onFocus: () => void;
}) {
  return (
    <>
      <div className="insp-head">
        <div>
          <div className="insp-title">{folder.name}</div>
          <div className="insp-meta mono" style={{ wordBreak: 'break-all' }}>
            {folder.fullPath}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 2 }}>
          <button className="btn" onClick={onFocus} title="Odaklan">
            <Compass size={14} />
          </button>
          <button className="btn" onClick={onClose} title="Kapat">
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-cell">
          <div className="metric-label">Klasör Boyutu</div>
          <div className="metric-val">{formatBytes(folder.sizeBytes)}</div>
        </div>
        <div className="stat-cell">
          <div className="metric-label">Pay</div>
          <div className="metric-val">%{folder.sharePercent}</div>
        </div>
        <div className="stat-cell" style={{ gridColumn: 'span 2' }}>
          <div className="metric-label">Taranan Dosya Sayısı</div>
          <div className="metric-val">{folder.fileCount.toLocaleString('tr-TR')}</div>
        </div>
      </div>
    </>
  );
}
