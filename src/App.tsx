import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  Compass,
  FolderSearch,
  Globe,
  HardDrive,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  SunMoon,
  X,
} from 'lucide-react';
import type {
  CitySnapshot,
  CityTheme,
  DistrictType,
  NetworkAppNode,
  StorageFolderNode,
} from '../shared/types.ts';
import { CityEngine, type HoverInfo } from './city/CityEngine.ts';
import { CATEGORY_STYLES, CITY_THEMES } from './city/themes.ts';
import { DemoSimulator } from './simulation/demoData.ts';
import { formatBytes, formatSpeed, formatTime } from './utils/format.ts';

export default function App() {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CityEngine | null>(null);
  const demoSimRef = useRef<DemoSimulator>(new DemoSimulator());

  const [mode, setMode] = useState<'live' | 'demo'>('live');
  const [wsConnected, setWsConnected] = useState(false);
  const [theme, setTheme] = useState<CityTheme>('cyber-night');
  const [autoRotate, setAutoRotate] = useState(false);

  const [liveSnapshot, setLiveSnapshot] = useState<CitySnapshot | null>(null);
  const [demoSnapshot, setDemoSnapshot] = useState<CitySnapshot>(() =>
    demoSimRef.current.nextSnapshot(),
  );

  const [selected, setSelected] = useState<{ id: string; district: DistrictType } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [scanInput, setScanInput] = useState('');
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  const activeSnapshot: CitySnapshot =
    mode === 'live' && liveSnapshot ? liveSnapshot : demoSnapshot;

  // Initialize Three.js CityEngine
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
      onHover: (info) => {
        setHoverInfo(info);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Push latest snapshot to 3D engine
  useEffect(() => {
    engineRef.current?.updateSnapshot(activeSnapshot);
  }, [activeSnapshot]);

  // Sync theme & auto-rotate
  useEffect(() => {
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    engineRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  // Connect live telemetry WebSocket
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
          const snap = JSON.parse(evt.data) as CitySnapshot;
          if (!cancelled) {
            setLiveSnapshot(snap);
            setScanInput((prev) => (prev ? prev : snap.scanPath));
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        if (!cancelled) {
          setWsConnected(false);
          retryTimer = window.setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);

  // Demo simulation heartbeat
  useEffect(() => {
    const id = window.setInterval(() => {
      setDemoSnapshot(demoSimRef.current.nextSnapshot());
    }, 1800);
    return () => clearInterval(id);
  }, []);

  const selectedData = useMemo(() => {
    if (!selected) return null;
    if (selected.district === 'network') {
      const app = activeSnapshot.apps.find((a) => a.id === selected.id);
      return app ? { district: 'network' as const, app } : null;
    }
    const folder = activeSnapshot.folders.find((f) => f.id === selected.id);
    return folder ? { district: 'storage' as const, folder } : null;
  }, [selected, activeSnapshot]);

  const hoveredData = useMemo(() => {
    if (!hoverInfo) return null;
    if (hoverInfo.district === 'network') {
      const app = activeSnapshot.apps.find((a) => a.id === hoverInfo.buildingId);
      return app ? { district: 'network' as const, app } : null;
    }
    const folder = activeSnapshot.folders.find((f) => f.id === hoverInfo.buildingId);
    return folder ? { district: 'storage' as const, folder } : null;
  }, [hoverInfo, activeSnapshot]);

  const handleTrustApp = async (app: NetworkAppNode) => {
    if (activeSnapshot.mode === 'demo') {
      demoSimRef.current.trustApp(app.id);
      setDemoSnapshot(demoSimRef.current.nextSnapshot());
      return;
    }
    try {
      await fetch('/api/trust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId: app.id }),
      });
    } catch {
      // ignore
    }
  };

  const handleTriggerAlert = async () => {
    if (activeSnapshot.mode === 'demo') {
      const targetId = demoSimRef.current.triggerRandomAlert();
      setDemoSnapshot(demoSimRef.current.nextSnapshot());
      setSelected({ id: targetId, district: 'network' });
      engineRef.current?.focusBuilding(targetId);
      return;
    }
    try {
      const res = await fetch('/api/trigger-alert', { method: 'POST' });
      const data = (await res.json()) as { targetId?: string };
      if (data.targetId) {
        setSelected({ id: data.targetId, district: 'network' });
        engineRef.current?.focusBuilding(data.targetId);
      }
    } catch {
      // ignore
    }
  };

  const handleScanPathSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim() || activeSnapshot.mode === 'demo') return;
    setScanMsg('Taranıyor…');
    try {
      const res = await fetch('/api/scan-path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: scanInput.trim() }),
      });
      if (res.ok) {
        setScanMsg('Güncellendi');
      } else {
        setScanMsg('Klasör bulunamadı');
      }
    } catch {
      setScanMsg('Sunucu erişilemedi');
    }
    window.setTimeout(() => setScanMsg(null), 2600);
  };

  const cycleTheme = () => {
    const order: CityTheme[] = ['cyber-night', 'synth-dusk', 'arctic-minimal'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  const focusEventBuilding = (buildingId?: string) => {
    if (!buildingId) return;
    const isNet = activeSnapshot.apps.some((a) => a.id === buildingId);
    const isDisk = activeSnapshot.folders.some((f) => f.id === buildingId);
    if (isNet) {
      setSelected({ id: buildingId, district: 'network' });
      engineRef.current?.focusBuilding(buildingId);
    } else if (isDisk) {
      setSelected({ id: buildingId, district: 'storage' });
      engineRef.current?.focusBuilding(buildingId);
    }
  };

  const isLightTheme = CITY_THEMES[theme].isLight;
  const driveUsedPct = Math.round(
    (activeSnapshot.drive.usedBytes / Math.max(1, activeSnapshot.drive.totalBytes)) * 100,
  );

  return (
    <div className={`app-root ${isLightTheme ? 'theme-light' : ''}`}>
      {/* Fullscreen Three.js WebGL City */}
      <div ref={canvasRef} className="canvas-host" />

      {/* TOP HUD */}
      <header className="hud-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="glass-panel brand-card">
            <div className="brand-icon">
              <Building2 size={20} />
            </div>
            <div>
              <div className="brand-title">
                NetCity
                <span
                  className={`live-dot ${activeSnapshot.mode === 'live' && wsConnected ? 'online' : 'demo'}`}
                />
              </div>
              <div className="brand-sub">
                {activeSnapshot.mode === 'live' && wsConnected
                  ? `Canlı İzleme · ${activeSnapshot.hostname}`
                  : 'İnteraktif Simülasyon Modu'}
              </div>
            </div>
          </div>

          <div className="glass-panel controls-bar">
            <div className="seg-group">
              <button
                className={`hud-btn ${mode === 'live' ? 'active' : ''}`}
                onClick={() => setMode('live')}
                title="Bilgisayarının gerçek ağ ve disk verisini göster"
              >
                <Radio size={13} />
                Canlı Sistem
              </button>
              <button
                className={`hud-btn ${mode === 'demo' ? 'active' : ''}`}
                onClick={() => setMode('demo')}
                title="Zengin simülasyon trafiğini izle"
              >
                <Sparkles size={13} />
                Demo
              </button>
            </div>

            <button className="hud-btn" onClick={cycleTheme} title="Şehir temasını değiştir">
              <SunMoon size={14} />
              {CITY_THEMES[theme].label}
            </button>

            <button
              className={`hud-btn ${autoRotate ? 'active' : ''}`}
              onClick={() => setAutoRotate((v) => !v)}
              title="Kamerayı yavaşça şehir etrafında döndür"
            >
              <Compass size={14} />
              Tur
            </button>

            <button
              className="hud-btn"
              onClick={() => engineRef.current?.resetCamera()}
              title="Kamerayı başlangıç açısına sıfırla"
            >
              <RotateCcw size={14} />
            </button>

            <button
              className="hud-btn danger"
              onClick={handleTriggerAlert}
              title="Bir binada şüpheli dış bağlantı alarmını test et"
            >
              <ShieldAlert size={14} />
              Alarm Testi
            </button>
          </div>
        </div>

        {/* Live Telemetry Strip */}
        <div className="metrics-strip">
          <div className="glass-panel metric-pill">
            <ArrowDown size={16} color="#22d3ee" />
            <div>
              <div className="metric-label">İndirme</div>
              <div className="metric-value">{formatSpeed(activeSnapshot.rxBytesPerSec)}</div>
            </div>
          </div>

          <div className="glass-panel metric-pill">
            <ArrowUp size={16} color="#c084fc" />
            <div>
              <div className="metric-label">Yükleme</div>
              <div className="metric-value">{formatSpeed(activeSnapshot.txBytesPerSec)}</div>
            </div>
          </div>

          <div className="glass-panel metric-pill">
            <Globe size={16} color="#34d399" />
            <div>
              <div className="metric-label">Bağlantı</div>
              <div className="metric-value">
                {activeSnapshot.totalConnections}{' '}
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
                  ({activeSnapshot.externalConnections} dış)
                </span>
              </div>
            </div>
          </div>

          <div className="glass-panel metric-pill">
            <HardDrive size={16} color="#f59e0b" />
            <div>
              <div className="metric-label">Disk ({activeSnapshot.drive.rootPath})</div>
              <div className="metric-value">
                %{driveUsedPct}{' '}
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
                  {formatBytes(activeSnapshot.drive.freeBytes)} boş
                </span>
              </div>
            </div>
          </div>

          {activeSnapshot.activeAlerts > 0 && (
            <div className="glass-panel metric-pill alert-pill">
              <AlertTriangle size={16} color="#ff2a4b" />
              <div>
                <div className="metric-label" style={{ color: '#fda4af' }}>
                  Aktif Alarm
                </div>
                <div className="metric-value" style={{ color: '#ff5c77' }}>
                  {activeSnapshot.activeAlerts} Bina
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* BOTTOM LEFT: Live Event Stream & Category Legend */}
      <aside className="hud-bottom-left">
        <div className="glass-panel feed-panel">
          <div className="panel-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Activity size={13} color="var(--accent-cyan)" />
              Canlı Şehir Akışı
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>
              {activeSnapshot.apps.length} uygulama · {activeSnapshot.folders.length} klasör
            </span>
          </div>

          <div className="event-list">
            {activeSnapshot.events.slice(0, 8).map((ev) => (
              <button
                key={ev.id}
                className={`event-item ${ev.severity === 'alert' ? 'alert' : ''}`}
                onClick={() => focusEventBuilding(ev.buildingId)}
              >
                {ev.severity === 'alert' ? (
                  <AlertTriangle size={14} color="#ff2a4b" style={{ flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <Radio size={13} color="#22d3ee" style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="event-title">{ev.title}</div>
                  <div className="event-detail">{ev.detail}</div>
                </div>
                <span className="event-time">{formatTime(ev.timestamp)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="glass-panel legend-bar">
          {(['browser', 'dev', 'media', 'system', 'security', 'storage'] as const).map((cat) => (
            <span key={cat} className="legend-chip">
              <span
                className="legend-swatch"
                style={{ background: CATEGORY_STYLES[cat].accentHex }}
              />
              {CATEGORY_STYLES[cat].label}
            </span>
          ))}
        </div>
      </aside>

      {/* BOTTOM RIGHT: Disk Scan Path Control */}
      <div className="hud-bottom-right">
        <form className="glass-panel disk-bar" onSubmit={handleScanPathSubmit}>
          <FolderSearch size={15} color="#f59e0b" />
          <input
            className="path-input"
            value={activeSnapshot.mode === 'demo' ? activeSnapshot.scanPath : scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            disabled={activeSnapshot.mode === 'demo'}
            placeholder="Taranacak klasör yolu..."
            title="Depolama gökdelenlerinin taranacağı klasör yolu"
          />
          <button
            type="submit"
            className="hud-btn active"
            disabled={activeSnapshot.mode === 'demo'}
          >
            {activeSnapshot.isDiskScanning ? 'Taranıyor…' : 'Tara'}
          </button>
          {scanMsg && (
            <span style={{ fontSize: 11, color: 'var(--accent-cyan)' }}>{scanMsg}</span>
          )}
        </form>
      </div>

      {/* RIGHT SLIDE-OVER INSPECTOR */}
      {selectedData && (
        <aside className="glass-panel inspector-panel">
          {selectedData.district === 'network' ? (
            <NetworkInspector
              app={selectedData.app}
              onClose={() => {
                setSelected(null);
                engineRef.current?.setSelected(null);
              }}
              onFocus={() => engineRef.current?.focusBuilding(selectedData.app.id)}
              onTrust={() => handleTrustApp(selectedData.app)}
            />
          ) : (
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

      {/* FLOATING HOVER TOOLTIP */}
      {hoverInfo && hoveredData && (
        <div
          className="hover-tooltip"
          style={{
            left: Math.min(window.innerWidth - 230, hoverInfo.screenX),
            top: Math.max(60, Math.min(window.innerHeight - 60, hoverInfo.screenY)),
          }}
        >
          {hoveredData.district === 'network' ? (
            <>
              <div className="tooltip-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  className="legend-swatch"
                  style={{ background: CATEGORY_STYLES[hoveredData.app.category].accentHex }}
                />
                {hoveredData.app.displayName}
              </div>
              <div className="tooltip-meta">
                {hoveredData.app.connectionCount} soket · {hoveredData.app.externalCount} dış ·{' '}
                {hoveredData.app.estimatedTrafficKbps.toFixed(0)} KB/s
              </div>
              {hoveredData.app.hasAlert && (
                <div style={{ color: '#ff5c77', fontSize: 11, fontWeight: 600, marginTop: 4 }}>
                  ⚠ Yeni harici bağlantı alarmı!
                </div>
              )}
            </>
          ) : (
            <>
              <div className="tooltip-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="legend-swatch" style={{ background: '#f59e0b' }} />
                {hoveredData.folder.name}
              </div>
              <div className="tooltip-meta">
                {formatBytes(hoveredData.folder.sizeBytes)} · %{hoveredData.folder.sharePercent} pay
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function NetworkInspector({
  app,
  onClose,
  onFocus,
  onTrust,
}: {
  app: NetworkAppNode;
  onClose: () => void;
  onFocus: () => void;
  onTrust: () => void;
}) {
  const catStyle = CATEGORY_STYLES[app.category];

  return (
    <>
      <div className="inspector-top">
        <div>
          <div className="inspector-name">{app.displayName}</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
            {app.name} · PID {app.pids.slice(0, 3).join(', ')}
          </div>
          <span
            className="inspector-badge"
            style={{
              background: `${catStyle.accentHex}22`,
              color: catStyle.accentHex,
              border: `1px solid ${catStyle.accentHex}55`,
            }}
          >
            {catStyle.label}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className="hud-btn" onClick={onFocus} title="Binaya odaklan">
            <Compass size={14} />
          </button>
          <button className="hud-btn" onClick={onClose} title="Kapat">
            <X size={15} />
          </button>
        </div>
      </div>

      {app.hasAlert && (
        <div className="alert-banner">
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <AlertTriangle size={14} color="#ff2a4b" />
            Dış Bağlantı Alarmı Aktif
          </div>
          <div>{app.alertReason}</div>
          <button className="primary-action-btn" onClick={onTrust}>
            <ShieldCheck size={15} />
            Güvenilir Olarak İşaretle (Alarmı Sustur)
          </button>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-box">
          <div className="metric-label">Aktif Soket</div>
          <div className="metric-value">{app.connectionCount}</div>
        </div>
        <div className="stat-box">
          <div className="metric-label">Dış Sunucu</div>
          <div className="metric-value">{app.externalCount}</div>
        </div>
        <div className="stat-box">
          <div className="metric-label">Tahmini Akış</div>
          <div className="metric-value">{app.estimatedTrafficKbps.toFixed(1)} KB/s</div>
        </div>
        <div className="stat-box">
          <div className="metric-label">Güven Durumu</div>
          <div
            className="metric-value"
            style={{ color: app.hasAlert ? '#ff5c77' : '#34d399', fontSize: 13 }}
          >
            {app.hasAlert ? 'Alarmda' : app.trusted ? 'Güvenilir' : 'Normal'}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <div className="panel-header" style={{ marginBottom: 6 }}>
          <span>Uzak Uç Noktalar ({app.endpoints.length})</span>
        </div>
        <div className="endpoint-list">
          {app.endpoints.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Aktif uzak uç nokta bulunamadı.
            </div>
          ) : (
            app.endpoints.map((ep, idx) => (
              <div key={`${ep.ip}-${ep.port}-${idx}`} className={`endpoint-row ${ep.isNew ? 'new-ext' : ''}`}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {ep.ip}:{ep.port}
                </span>
                <span style={{ color: ep.isExternal ? '#22d3ee' : 'var(--text-muted)', flexShrink: 0 }}>
                  {ep.protocol} · {ep.isExternal ? 'DIŞ' : 'YEREL'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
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
      <div className="inspector-top">
        <div>
          <div className="inspector-name">{folder.name}</div>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: 'var(--text-muted)',
              wordBreak: 'break-all',
              marginTop: 2,
            }}
          >
            {folder.fullPath}
          </div>
          <span
            className="inspector-badge"
            style={{
              background: 'rgba(245, 158, 11, 0.16)',
              color: '#fbbf24',
              border: '1px solid rgba(245, 158, 11, 0.4)',
            }}
          >
            Depolama Gökdeleni
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className="hud-btn" onClick={onFocus} title="Gökdelene odaklan">
            <Compass size={14} />
          </button>
          <button className="hud-btn" onClick={onClose} title="Kapat">
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-box">
          <div className="metric-label">Toplam Boyut</div>
          <div className="metric-value" style={{ color: '#fbbf24' }}>
            {formatBytes(folder.sizeBytes)}
          </div>
        </div>
        <div className="stat-box">
          <div className="metric-label">Bölge Payı</div>
          <div className="metric-value">%{folder.sharePercent}</div>
        </div>
        <div className="stat-box">
          <div className="metric-label">Taranan Dosya</div>
          <div className="metric-value">{folder.fileCount.toLocaleString('tr-TR')}</div>
        </div>
        <div className="stat-box">
          <div className="metric-label">Durum</div>
          <div className="metric-value" style={{ fontSize: 13, color: '#34d399' }}>
            {folder.isScanning ? 'Taranıyor…' : 'Hazır'}
          </div>
        </div>
      </div>
    </>
  );
}
