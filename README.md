# NetCity — Canlı Ağ & Disk Trafiği İzometrik 3D Şehri

> Bilgisayarınızın canlı ağ bağlantılarını, uygulama trafiğini ve disk kullanımını sıkıcı tablolar yerine **yaşayan izometrik bir 3D siber şehir** olarak görselleştiren açık kaynaklı izleme aracı.

![Durum](https://img.shields.io/badge/durum-aktif-22d3ee?style=flat-square)
![Teknoloji](https://img.shields.io/badge/Three.js-WebGL%20%2B%20Bloom-c084fc?style=flat-square)
![Stack](https://img.shields.io/badge/TypeScript-React%20%2B%20Node.js-34d399?style=flat-square)
![Lisans](https://img.shields.io/badge/lisans-MIT-f59e0b?style=flat-square)

---

## Ne Yapıyoruz?

Çoğu sistem izleme aracı (Görev Yöneticisi, `netstat`, disk analizörleri) veriyi soğuk metin satırları ve statik listeler olarak sunar. **NetCity**, bilgisayarınızın o an içinde olup bitenleri sezgisel ve sinematik bir 3D şehir mimarisine dönüştürür:

- **Ağ Çekirdeği Bölgesi (Sol Bölge):** İnternete bağlanan her aktif uygulama (Chrome, VS Code, Discord, Steam, Node.js, Windows servisleri vb.) kendi kategorisine uygun mimaride ışıklı bir bina olarak yükselir. Bağlantı sayısı ve veri akışı arttıkça bina büyür ve çatısındaki holografik halka hızlanır.
- **Depolama Gökdelenleri (Sağ Bölge):** Seçtiğiniz dizindeki klasörler kapladıkları alana oranla dev veri kuleleri (gökdelenler) olarak inşa edilir.
- **Gökyüzünde Canlı Veri Kargo Hatları:** Uygulama binalarından gökyüzünde dönen yörünge geçitlerine (*WEB / HTTPS*, *BULUT / API*, *DNS / YEREL*, *HARİCİ*) uzanan kavisli enerji yayları üzerinde canlı veri paketleri akar.
- **Şüpheli / Yeni Dış Bağlantı Alarmı:** Bilinmeyen bir uygulama yeni bir dış sunucuya ya da olağandışı bir porta bağlandığında binanın çatısında dönen kırmızı siren ışıkları ve yayılan radar şok dalgaları yanar. Binaya tıklayıp uç noktaları inceleyebilir veya tek tıkla **"Güvenilir Olarak İşaretle"** diyerek alarmı susturabilirsiniz.
- **3 Atmosfer Teması:** *Gece Siber*, *Gün Batımı* ve *Buzul Minimal* ışık/sis/bloom temaları arasında anlık geçiş.
- **Canlı Sistem + Demo Modu:** Kendi bilgisayarınızın gerçek ağ/disk verisini izleyebilir ya da tek tıkla zenginleştirilmiş Demo Simülasyon Moduna geçebilirsiniz.

---

## Mimari

```text
net-city/
├── server/
│   ├── index.ts              # Express REST + WebSocket (/ws) telemetri sunucusu
│   ├── networkCollector.ts   # Gerçek zamanlı soket, PID eşleştirme, RX/TX ve alarm algılama
│   └── diskScanner.ts        # Asenkron, zaman-sınırlı klasör & disk kapasite tarayıcı
├── shared/
│   └── types.ts              # Sunucu ve istemci arası ortak TypeScript şemaları
└── src/
    ├── city/
    │   ├── CityEngine.ts     # Three.js sahnesi, UnrealBloomPass, kamera & raycasting
    │   ├── BuildingFactory.ts# Prosedürel çok katmanlı binalar, çatı detayları ve sirenler
    │   ├── TrafficSystem.ts  # Yörünge bulut geçitleri, Bézier veri yayları, sokak trafiği
    │   ├── textures.ts       # Prosedürel pencere, veri rafı ve devre-yol canvas dokuları
    │   └── themes.ts         # Gece Siber / Gün Batımı / Buzul Minimal paletleri
    ├── simulation/
    │   └── demoData.ts       # İnteraktif demo trafik ve alarm simülatörü
    └── App.tsx               # Cam efektli (glassmorphism) Türkçe HUD ve Bina Müfettişi
```

---

## Kurulum ve Çalıştırma

### Gereksinimler
- **Node.js 20+** (Windows, Linux veya macOS)

### Adımlar

```bash
# Bağımlılıkları yükle
npm install

# Canlı telemetri sunucusunu + 3D arayüzü birlikte başlat
npm run dev
```

Tarayıcıda **`http://localhost:5173`** adresini açın.

### Production Derlemesi

```bash
npm run build
npm start
```

Production modunda uygulama tek port üzerinden (`http://localhost:3456`) sunulur.

---

## Kontroller

| Eylem | Açıklama |
| --- | --- |
| **Sol Tık + Sürükle** | Şehrin etrafında kamerayı döndür |
| **Sağ Tık + Sürükle** | Haritayı kaydır (Pan) |
| **Tekerlek (Scroll)** | Yakınlaştır / Uzaklaştır |
| **Binaya Tıkla** | Bina Müfettişini aç (PID, uzak IP'ler, disk boyutu, alarm kontrolü) |
| **Alarm Testi** | Rastgele bir binada kırmızı siren ve radar şok dalgasını anında test et |

---

## Yol Haritası

- [ ] Uygulama bazlı gerçek zamanlı (per-process) bayt/sn ölçümü (ETW / eBPF desteği)
- [ ] Harici IP adresleri için lokal GeoIP ülke bayrağı ve ASN etiketi
- [ ] Electron / Tauri ile sistem tepsisinde (system tray) çalışan bağımsız masaüstü paketi
- [ ] PNG / WebM ekran görüntüsü ve döngüsel GIF dışa aktarma butonu

---

## Lisans

[MIT](LICENSE)
