import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AppWindow,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  FolderSearch,
  HardDrive,
  Laptop,
  Monitor,
  Pencil,
  Printer,
  Radar,
  RefreshCw,
  RotateCcw,
  Router,
  ShieldCheck,
  Smartphone,
  Tag,
  Tv,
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

function DeviceIcon({ kind, size = 15 }: { kind: LanDeviceNode['deviceKind']; size?: number }) {
  if (kind === 'router') return <Router size={size} color="#dc2626" />;
  if (kind === 'this-pc') return <Laptop size={size} color="#2563eb" />;
  if (kind === 'phone') return <Smartphone size={size} color="#15803d" />;
  if (kind === 'tv') return <Tv size={size} color="#7c3aed" />;
  if (kind === 'printer') return <Printer size={size} color="#b45309" />;
  if (kind === 'computer') return <Monitor size={size} color="#0d9488" />;
  return <Wifi size={size} color="#15803d" />;
}

export default function App() {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CityEngine | null>(null);

  const [wsConnected, setWsConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<CitySnapshot | null>(null);
  const [theme, setTheme] = useState<CityTheme>('daylight');
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [dirTab, setDirTab] = useState<DirTab>('lan');

  // Collapsible window states
  const [directoryOpen, setDirectoryOpen] = useState(true);
  const [metricsOpen, setMetricsOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [diskBarOpen, setDiskBarOpen] = useState(false);
  const [lanPanelOpen, setLanPanelOpen] = useState(false);

  const [selected, setSelected] = useState<{ id: string; district: DistrictType } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [scanInput, setScanInput] = useState('');
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new CityEngine(canvasRef.current, {
      onSelect: (buildingId, district) => {
        if (buildingId && district) {
          setSelected({ id: buildingId, district });
          setInspectorOpen(true);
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
    if (snapshot) engineRef.current?.updateSnapshot(snapshot);
  }, [snapshot]);

  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    engineRef.current?.setShowLabels(showAllLabels);
  }, [showAllLabels]);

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
    setInspectorOpen(true);
    setLanPanelOpen(false);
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

  const handleSaveAlias = async (device: LanDeviceNode, nextName: string) => {
    const key = device.mac !== 'Bilinmiyor' && device.mac !== 'Bu Bilgisayar' ? device.mac : device.ip;
    try {
      await fetch('/api/device-alias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, name: nextName }),
      });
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
      setScanMsg('Hata');
    }
    window.setTimeout(() => setScanMsg(null), 2200);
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
          <RefreshCw size={15} />
          Yerel ağ cihazları ve bağlantılar taranıyor…
        </div>
      )}

      {/* LEFT COLUMN: Compact Brand + Controls + Collapsible Directory */}
      <aside className="hud-left-col">
        <div className="card brand-card">
          <div className="brand-left">
            <div className="brand-mark">
              <Building2 size={17} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">
                NetCity
                <span className={`status-dot ${wsConnected ? '' : 'offline'}`} />
              </div>
              <div className="brand-sub">
                {snapshot ? `${snapshot.hostname} · ${snapshot.localIp}` : 'Bağlanıyor…'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 2 }}>
            <button
              className="btn primary"
              onClick={() => setLanPanelOpen(true)}
              title="Ağdaki tüm cihazların isimlerini, açık servislerini ve aktivitelerini gör"
            >
              <Radar size={13} />
              Ağ Paneli
            </button>
            <button
              className="btn"
              onClick={() => engineRef.current?.resetCamera()}
              title="Kamerayı sıfırla"
            >
              <RotateCcw size={13} />
            </button>
          </div>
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

          <button
            className={`btn ${showAllLabels ? 'active' : ''}`}
            onClick={() => setShowAllLabels((v) => !v)}
            title="Tüm uygulama ve disk binalarının isim tabelalarını aç/kapat"
          >
            <Tag size={12} />
            Tüm İsimler
          </button>
        </div>

        {/* Collapsible Directory Window */}
        <div className={`card directory-card ${directoryOpen ? 'open' : ''}`}>
          <button
            className="panel-toggle-head"
            onClick={() => setDirectoryOpen((v) => !v)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Wifi size={13} color="var(--accent)" />
              Şehir Rehberi
              <span style={{ fontWeight: 500, fontSize: 11, color: 'var(--text-muted)' }}>
                ({snapshot?.lanDevices.length ?? 0} cihaz · {snapshot?.apps.length ?? 0} uyg.)
              </span>
            </span>
            {directoryOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {directoryOpen && (
            <div className="directory-body">
              <div className="tab-row">
                <button
                  className={`tab-btn ${dirTab === 'lan' ? 'active' : ''}`}
                  onClick={() => setDirTab('lan')}
                >
                  <Wifi size={11} />
                  Cihaz ({snapshot?.lanDevices.length ?? 0})
                </button>
                <button
                  className={`tab-btn ${dirTab === 'apps' ? 'active' : ''}`}
                  onClick={() => setDirTab('apps')}
                >
                  <AppWindow size={11} />
                  Uyg. ({snapshot?.apps.length ?? 0})
                </button>
                <button
                  className={`tab-btn ${dirTab === 'storage' ? 'active' : ''}`}
                  onClick={() => setDirTab('storage')}
                >
                  <HardDrive size={11} />
                  Disk ({snapshot?.folders.length ?? 0})
                </button>
              </div>

              <div className="dir-list">
                {dirTab === 'lan' &&
                  snapshot?.lanDevices.map((dev) => (
                    <button
                      key={dev.id}
                      className={`dir-item ${selected?.id === dev.id ? 'selected' : ''}`}
                      onClick={() => focusItem(dev.id, 'lan')}
                    >
                      <span style={{ marginTop: 2 }}>
                        <DeviceIcon kind={dev.deviceKind} size={14} />
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="dir-title">
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {dev.displayName}
                          </span>
                          <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
                            {dev.latencyMs !== null ? `${dev.latencyMs}ms` : dev.ip}
                          </span>
                        </div>
                        <div className="dir-sub">{dev.activitySummary}</div>
                      </div>
                    </button>
                  ))}

                {dirTab === 'apps' &&
                  snapshot?.apps.map((app) => (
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
                          <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            {app.connectionCount} bağl.
                          </span>
                        </div>
                        <div className="dir-sub">
                          → {app.connectedServices.slice(0, 2).join(', ') || 'Yerel'}
                        </div>
                      </div>
                    </button>
                  ))}

                {dirTab === 'storage' &&
                  snapshot?.folders.map((folder) => (
                    <button
                      key={folder.id}
                      className={`dir-item ${selected?.id === folder.id ? 'selected' : ''}`}
                      onClick={() => focusItem(folder.id, 'storage')}
                    >
                      <span className="swatch" style={{ background: '#b45309' }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="dir-title">
                          <span>{folder.name}</span>
                          <span className="mono" style={{ fontSize: 10.5 }}>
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
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT COLUMN: Collapsible Metrics + Collapsible Inspector + Collapsible Disk Bar */}
      <div className="hud-right-col">
        {snapshot && (
          <div className="metrics-row">
            {metricsOpen && (
              <>
                <div className="card metric-chip">
                  <ArrowDown size={13} color="#2563eb" />
                  <div>
                    <div className="metric-label">İndirme</div>
                    <div className="metric-val">{formatSpeed(snapshot.rxBytesPerSec)}</div>
                  </div>
                </div>
                <div className="card metric-chip">
                  <ArrowUp size={13} color="#0d9488" />
                  <div>
                    <div className="metric-label">Yükleme</div>
                    <div className="metric-val">{formatSpeed(snapshot.txBytesPerSec)}</div>
                  </div>
                </div>
                <div className="card metric-chip">
                  <HardDrive size={13} color="#b45309" />
                  <div>
                    <div className="metric-label">Disk ({snapshot.drive.rootPath})</div>
                    <div className="metric-val">
                      %{driveUsedPct} · {formatBytes(snapshot.drive.freeBytes)} boş
                    </div>
                  </div>
                </div>
              </>
            )}
            <button
              className="card btn"
              style={{ padding: '8px 10px' }}
              onClick={() => setMetricsOpen((v) => !v)}
              title={metricsOpen ? 'Üst istatistikleri gizle' : 'Üst istatistikleri göster'}
            >
              <Activity size={13} />
              {metricsOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>
        )}

        {/* Collapsible Selected Building / Device Inspector */}
        {selectedData && snapshot && (
          <aside className={`card inspector-card ${inspectorOpen ? 'open' : ''}`}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingRight: 6 }}>
              <button
                className="panel-toggle-head"
                onClick={() => setInspectorOpen((v) => !v)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  {selectedData.district === 'lan' && (
                    <DeviceIcon kind={selectedData.dev.deviceKind} size={15} />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selectedData.district === 'apps'
                      ? selectedData.app.displayName
                      : selectedData.district === 'lan'
                        ? selectedData.dev.displayName
                        : selectedData.folder.name}
                  </span>
                </span>
                {inspectorOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              <button
                className="btn"
                onClick={() => {
                  setSelected(null);
                  engineRef.current?.setSelected(null);
                }}
                title="Pencereyi kapat"
              >
                <X size={14} />
              </button>
            </div>

            {inspectorOpen && (
              <div className="inspector-body">
                {selectedData.district === 'apps' && (
                  <AppInspector
                    app={selectedData.app}
                    gatewayIp={snapshot.gatewayIp}
                    onFocus={() => engineRef.current?.focusBuilding(selectedData.app.id)}
                    onTrust={() => handleTrustApp(selectedData.app.id)}
                  />
                )}
                {selectedData.district === 'lan' && (
                  <LanDeviceInspector
                    device={selectedData.dev}
                    allDevices={snapshot.lanDevices}
                    gatewayIp={snapshot.gatewayIp}
                    onFocus={() => engineRef.current?.focusBuilding(selectedData.dev.id)}
                    onSelectDevice={(id) => focusItem(id, 'lan')}
                    onSaveAlias={(name) => handleSaveAlias(selectedData.dev, name)}
                  />
                )}
                {selectedData.district === 'storage' && (
                  <StorageInspector
                    folder={selectedData.folder}
                    onFocus={() => engineRef.current?.focusBuilding(selectedData.folder.id)}
                  />
                )}
              </div>
            )}
          </aside>
        )}

        {/* Collapsible Disk Scanner Bar */}
        {snapshot && (
          <div className="card disk-bar">
            {diskBarOpen ? (
              <form
                onSubmit={handleScanPathSubmit}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <FolderSearch size={14} color="#b45309" />
                <input
                  className="text-input mono"
                  style={{ width: 205, fontSize: 11 }}
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="Klasör yolu..."
                />
                <button type="submit" className="btn active">
                  {snapshot.isDiskScanning ? '…' : 'Tara'}
                </button>
                {scanMsg && <span style={{ fontSize: 11, color: 'var(--accent)' }}>{scanMsg}</span>}
                <button
                  type="button"
                  className="btn"
                  onClick={() => setDiskBarOpen(false)}
                  title="Küçült"
                >
                  <X size={13} />
                </button>
              </form>
            ) : (
              <button className="btn" onClick={() => setDiskBarOpen(true)}>
                <FolderSearch size={13} color="#b45309" />
                Disk Klasörü
              </button>
            )}
          </div>
        )}
      </div>

      {/* DEDICATED LAN DEVICES & ACTIVITY PANEL */}
      {lanPanelOpen && snapshot && (
        <div className="lan-modal-backdrop" onClick={() => setLanPanelOpen(false)}>
          <div className="card lan-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lan-modal-head">
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Radar size={18} color="var(--accent)" />
                  Ağdaki Cihazlar & Canlı Aktivite ({snapshot.lanDevices.length} cihaz)
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  Modem: <span className="mono">{snapshot.gatewayIp || '—'}</span> · Bu Bilgisayar:{' '}
                  <span className="mono">{snapshot.localIp}</span>
                  {snapshot.isLanProbing ? ' · Servisler ve isimler taranıyor…' : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn primary" onClick={handleRescanLan}>
                  <RefreshCw size={13} />
                  Derin Tara
                </button>
                <button className="btn" onClick={() => setLanPanelOpen(false)}>
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="lan-modal-body">
              {snapshot.lanDevices.map((dev) => (
                <LanDeviceCard
                  key={dev.id}
                  device={dev}
                  onFocus={() => focusItem(dev.id, 'lan')}
                  onSaveAlias={(name) => handleSaveAlias(dev, name)}
                />
              ))}
            </div>

            <div className="lan-modal-foot">
              <strong>Bilgi:</strong> Modern Wi-Fi ve switch ağlarında diğer cihazların dış internet trafiği
              (hangi siteye girdikleri) doğrudan modem üzerinden şifreli gider ve bu bilgisayardan görülmez.
              NetCity, aynı ağda teknik olarak okunabilen tüm gerçek verileri toplar: NetBIOS / DNS / UPnP cihaz
              isimleri, MAC üreticisi, anlık ping gecikmesi, açık yerel servis portları (iOS, AirPlay, Google Cast,
              SMB, SSH, yazıcı, HTTP paneli) ve bu bilgisayarla doğrudan kurulan bağlantılar. Özel MAC kullanan
              telefonlara istediğin ismi verip kalıcı olarak kaydedebilirsin.
            </div>
          </div>
        </div>
      )}

      {/* CLEAN HOVER TOOLTIP */}
      {hoverInfo && hoveredData && !lanPanelOpen && (
        <div
          className="hover-tip"
          style={{
            left: Math.min(window.innerWidth - 265, hoverInfo.screenX),
            top: Math.max(52, Math.min(window.innerHeight - 56, hoverInfo.screenY)),
          }}
        >
          {hoveredData.district === 'apps' && (
            <>
              <div className="hover-tip-title">{hoveredData.app.displayName}</div>
              <div className="hover-tip-sub">
                {hoveredData.app.connectionCount} bağl. →{' '}
                {hoveredData.app.connectedServices.slice(0, 2).join(', ') || 'Yerel'}
              </div>
            </>
          )}
          {hoveredData.district === 'lan' && (
            <>
              <div className="hover-tip-title">{hoveredData.dev.displayName}</div>
              <div className="hover-tip-sub">{hoveredData.dev.activitySummary}</div>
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

function LanDeviceCard({
  device,
  onFocus,
  onSaveAlias,
}: {
  device: LanDeviceNode;
  onFocus: () => void;
  onSaveAlias: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(device.customName || device.displayName);

  const submitAlias = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveAlias(draft);
    setEditing(false);
  };

  return (
    <div className="lan-device-card">
      <div className="lan-device-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <DeviceIcon kind={device.deviceKind} size={17} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
              {device.displayName}
              {!device.isSelf && (
                <button
                  className="btn"
                  style={{ padding: '2px 5px' }}
                  onClick={() => {
                    setDraft(device.customName || device.displayName);
                    setEditing((v) => !v);
                  }}
                  title="Bu cihaza özel isim ver"
                >
                  <Pencil size={11} />
                </button>
              )}
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {device.ip} · {device.mac}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          <span className={device.isOnline ? 'badge-online' : 'badge-idle'}>
            {device.isOnline
              ? device.latencyMs !== null
                ? `Aktif · ${device.latencyMs} ms`
                : 'Aktif'
              : 'Uyku / Pasif'}
          </span>
          <button className="btn" onClick={onFocus} title="Şehirde bu binaya git">
            <Compass size={13} />
          </button>
        </div>
      </div>

      {editing && (
        <form className="alias-form" onSubmit={submitAlias}>
          <input
            className="text-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Örn: Salon TV, Ahmet'in Telefonu..."
            autoFocus
          />
          <button type="submit" className="btn primary">
            <Check size={13} />
            Kaydet
          </button>
        </form>
      )}

      <div style={{ fontSize: 12, color: 'var(--text-main)', lineHeight: 1.4 }}>
        {device.activitySummary}
      </div>

      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        <strong>Üretici:</strong> {device.vendor}
        {device.hostname ? ` · Hostname: ${device.hostname}` : ''}
        {device.upnpInfo ? ` · UPnP: ${device.upnpInfo}` : ''}
      </div>

      {device.openServices.length > 0 && (
        <div className="service-chips">
          {device.openServices.map((svc) => (
            <span key={svc.port} className="service-chip" title={svc.description}>
              {svc.name} (:{svc.port})
            </span>
          ))}
        </div>
      )}

      {device.directAppsFromThisPc.length > 0 && (
        <div className="service-chips">
          {device.directAppsFromThisPc.map((appName) => (
            <span key={appName} className="service-chip green">
              Bu PC ile konuşuyor: {appName}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function AppInspector({
  app,
  gatewayIp,
  onFocus,
  onTrust,
}: {
  app: NetworkAppNode;
  gatewayIp: string;
  onFocus: () => void;
  onTrust: () => void;
}) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {app.name} · PID {app.pids.slice(0, 3).join(', ')}
        </span>
        <button className="btn" onClick={onFocus}>
          <Compass size={13} />
          Odaklan
        </button>
      </div>

      <div className="chain-box">
        <div className="chain-title">Nereye Bağlı?</div>
        <div className="chain-flow">
          <span className="chain-node">{app.displayName}</span>
          <ArrowRight size={12} color="var(--text-muted)" />
          <span className="chain-node">Modem ({gatewayIp || 'Ağ Geçidi'})</span>
          <ArrowRight size={12} color="var(--text-muted)" />
          <span className="chain-node" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
            {app.connectedServices.slice(0, 2).join(', ') || 'Yerel Ağ'}
          </span>
        </div>
        <div className="chain-desc">
          <strong>{app.connectionCount}</strong> aktif soket · <strong>{app.externalCount}</strong> dış sunucu.
        </div>
      </div>

      {app.hasAlert && (
        <div className="alert-box">
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
            <AlertTriangle size={13} />
            Olağandışı Bağlantı Uyarısı
          </div>
          <div style={{ marginTop: 3 }}>{app.alertReason}</div>
          <button className="trust-btn" onClick={onTrust}>
            <ShieldCheck size={13} />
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

      <div style={{ marginTop: 11 }}>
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
              <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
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
  onFocus,
  onSelectDevice,
  onSaveAlias,
}: {
  device: LanDeviceNode;
  allDevices: LanDeviceNode[];
  gatewayIp: string;
  onFocus: () => void;
  onSelectDevice: (id: string) => void;
  onSaveAlias: (name: string) => void;
}) {
  const [alias, setAlias] = useState(device.customName || '');
  const attachedDevices = allDevices.filter((d) => !d.isGateway);

  useEffect(() => {
    setAlias(device.customName || '');
  }, [device.id, device.customName]);

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {device.ip} · {device.mac}
        </span>
        <button className="btn" onClick={onFocus}>
          <Compass size={13} />
          Odaklan
        </button>
      </div>

      <div className="chain-box">
        <div className="chain-title">Cihaz Aktivitesi & Durumu</div>
        <div style={{ fontSize: 12, lineHeight: 1.45 }}>{device.activitySummary}</div>
        {!device.isGateway && (
          <div className="chain-flow" style={{ marginTop: 8 }}>
            <span className="chain-node">{device.displayName}</span>
            <ArrowRight size={12} color="var(--text-muted)" />
            <span className="chain-node">Modem ({gatewayIp})</span>
          </div>
        )}
      </div>

      {!device.isSelf && (
        <form
          className="alias-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSaveAlias(alias);
          }}
        >
          <input
            className="text-input"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            placeholder="Cihaza özel isim ver (örn: Telefonum)..."
          />
          <button type="submit" className="btn primary">
            <Check size={13} />
            Kaydet
          </button>
        </form>
      )}

      <div className="stat-grid">
        <div className="stat-cell">
          <div className="metric-label">Üretici</div>
          <div className="metric-val" style={{ fontSize: 11.5 }}>{device.vendor}</div>
        </div>
        <div className="stat-cell">
          <div className="metric-label">Ping Gecikmesi</div>
          <div className="metric-val">
            {device.latencyMs !== null ? `${device.latencyMs} ms` : device.isOnline ? 'Aktif' : 'Yanıt yok'}
          </div>
        </div>
        {device.hostname && (
          <div className="stat-cell" style={{ gridColumn: 'span 2' }}>
            <div className="metric-label">Keşfedilen Ağ Adı (Hostname)</div>
            <div className="metric-val" style={{ fontSize: 12 }}>{device.hostname}</div>
          </div>
        )}
      </div>

      {device.openServices.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="chain-title">Açık Yerel Servisler</div>
          <div className="ep-list">
            {device.openServices.map((svc) => (
              <div key={svc.port} className="ep-row">
                <div>
                  <div style={{ fontWeight: 600 }}>{svc.name}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{svc.description}</div>
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--accent)' }}>:{svc.port}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {device.directAppsFromThisPc.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="chain-title">Bu Bilgisayardan Bağlı Uygulamalar</div>
          <div className="service-chips">
            {device.directAppsFromThisPc.map((name) => (
              <span key={name} className="service-chip green">{name}</span>
            ))}
          </div>
        </div>
      )}

      {device.isGateway && attachedDevices.length > 0 && (
        <div style={{ marginTop: 11 }}>
          <div className="chain-title">Bu Modeme Bağlı Cihazlar ({attachedDevices.length})</div>
          <div className="ep-list">
            {attachedDevices.map((d) => (
              <button key={d.id} className="dir-item" onClick={() => onSelectDevice(d.id)}>
                <DeviceIcon kind={d.deviceKind} size={14} />
                <div style={{ flex: 1 }}>
                  <div className="dir-title">
                    <span>{d.displayName}</span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{d.ip}</span>
                  </div>
                  <div className="dir-sub">{d.activitySummary}</div>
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
  onFocus,
}: {
  folder: StorageFolderNode;
  onFocus: () => void;
}) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
          {folder.fullPath}
        </span>
        <button className="btn" onClick={onFocus}>
          <Compass size={13} />
          Odaklan
        </button>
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
          <div className="metric-label">Taranan Dosya</div>
          <div className="metric-val">{folder.fileCount.toLocaleString('tr-TR')}</div>
        </div>
      </div>
    </>
  );
}
