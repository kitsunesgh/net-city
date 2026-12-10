# NetCity — Canlı Ağ, Cihaz & Disk İzometrik 3D Şehri

> Bilgisayarınızın canlı ağ bağlantılarını, aynı Wi-Fi/yerel ağa bağlı gerçek cihazları ve disk kullanımını neonsuz, sade ve okunabilir **minyatür bir 3D şehir maketi** olarak gösteren açık kaynaklı araç.

![Durum](https://img.shields.io/badge/durum-canlı%20veri-16a34a?style=flat-square)
![Grafik](https://img.shields.io/badge/Three.js-Mimari%20İzometrik%20Şehir-2563eb?style=flat-square)
![Stack](https://img.shields.io/badge/TypeScript-React%20%2B%20Node.js-0d9488?style=flat-square)
![Lisans](https://img.shields.io/badge/lisans-MIT-b45309?style=flat-square)

---

## Ne Yapıyoruz?

**NetCity**, tamamen **gerçek ve canlı** sistem verileriyle (demo/sahte simülasyon olmadan) ev veya ofis ağınızı 3 anlaşılır mahallede görselleştirir:

- **Yerel Ağ Mahallesi (Modem & Bağlı Cihazlar):** Merkez meydanda **Modem / Ağ Geçidi** kulesi yer alır. Çevresinde aynı Wi-Fi / LAN üzerindeki gerçek cihazlar (`arp -a`, ağ geçidi tespiti, MAC üretici ve hostname çözümlemesiyle) ev/bina olarak dizilir ve hangisinin modeme bağlı olduğu doğrudan görünür.
- **Uygulamalar Merkezi:** Bu bilgisayarda internete bağlanan açık programlar (Chrome, VS Code, Discord, Steam, Riot Client, Windows Servisleri vb.) ofis binaları olarak yükselir. Bir binanın üzerine geldiğinizde veya tıkladığınızda **`Uygulama → Modem → Hedef Servis (Google, Cloudflare, GitHub, Steam vb.)`** bağlantı zinciri net şekilde vurgulanır.
- **Depolama Bölgesi (Kanalın Karşısı):** Seçtiğiniz dizindeki klasörler kapladıkları boyuta göre depo/arşiv binaları olarak sıralanır.
- **Gerçekçi Minyatür Şehir Görünümü:** Aşırı parlak neon efektleri yerine doğal gün ışığı, yumuşak gölgeler, park ağaçları, asfalt yollar, yaya geçitleri, mavi kanal, köprüler ve hareketli minyatür araçlar.
- **3 Doğal Atmosfer:** *Gündüz*, *Akşamüstü* ve *Gece* temaları.

---

## Kurulum ve Çalıştırma

### Gereksinimler
- **Node.js 20+** (Windows, Linux veya macOS)

### Çalıştırma

```bash
npm install
npm run dev
```

Tarayıcıda **`http://localhost:5173`** adresini açın.

### Production Derlemesi

```bash
npm run build
npm start
```

---

## Kontroller

| Eylem | Açıklama |
| --- | --- |
| **Sol Tık + Sürükle** | Şehrin etrafında kamerayı döndür |
| **Sağ Tık + Sürükle** | Haritayı kaydır |
| **Tekerlek (Scroll)** | Yakınlaştır / Uzaklaştır |
| **Binaya veya Sol Listeye Tıkla** | O bina/cihazın tam olarak neye bağlı olduğunu vurgula ve detaylarını aç |
| **İsimler** | Binaların üstündeki isim tabelalarını açıp kapat |

---

## Lisans

[MIT](LICENSE)
