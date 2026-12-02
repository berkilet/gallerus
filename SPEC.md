# Proje: "Taslak" — Whimsical tarzı diyagram, wireframe ve kart uygulaması

> Çalışma adı "Taslak"tır; değiştirilebilir. Bu dosya proje kökünde `SPEC.md` olarak durur; her fazın başında yeniden okunur.
> (Kullanıcının verdiği proje tanımının aynen saklanmış kopyasıdır. Sapmalar `DECISIONS.md` içinde kayıtlıdır.)

## 0. Görev tanımı
Whimsical'deki kadar doğal ve akıcı hissettiren bir masaüstü çizim uygulaması. Kullanıcı hazır element kütüphanesinden sürükle-bırak ile **diyagramlar** (akış şeması, swimlane, organizasyon/şirket yapısı, mind map, sequence, veri grafikleri), **wireframe'ler** ve **kartlar** oluşturur; çıktıyı **PNG, JPG ve PDF** olarak alır.

**Birinci öncelik:** Hazır, kolay kullanılan element ve şablon kütüphanesi; Whimsical kalitesinde renk, font ve etkileşim hissi. Serbest el çizimi ikincildir.

Uygulama **ayrı repoda, bağımsız** geliştirilir ve kendi başına eksiksiz çalışır. Nihai hâlde kullanıcının başlatıcı uygulamasına ayrı bir çalışmayla modül olarak entegre edilecek. Bu repoda entegrasyon **yapılmaz**; ancak kolay entegre edilecek şekilde tasarlanır (Bölüm 2).

**Kapsam dışı (şimdilik):** Başlatıcı entegrasyonu, installer (MSI/NSIS), otomatik güncelleme, bulut senkronizasyonu, çok kullanıcılı eş zamanlı düzenleme.

## 1. Teknoloji yığını
| Alan | Seçim |
|---|---|
| Dil | TypeScript (strict) |
| Arayüz | React 18+ ve Vite |
| Masaüstü kabuğu | Tauri 2 (Windows'ta WebView2). Çıktı: kurulumsuz taşınabilir tek `.exe` (`tauri build --no-bundle`) |
| Tuval / etkileşim | React Flow (@xyflow/react, MIT) |
| Otomatik yerleşim | elkjs: `layered` (akış şeması), `mrtree` (org chart / mind map) |
| Durum yönetimi | Zustand + Immer; undo/redo Immer patch'leri ile |
| Zengin metin | TipTap (yalnızca düzenleme sırasında overlay editör) |
| PDF | jsPDF + svg2pdf.js (vektörel; TTF fontlar gömülü) |
| PNG/JPG | Export SVG'sinin ölçekli `<canvas>`'a rasterleştirilmesi |
| Metinden diyagram | Mermaid flowchart alt kümesi için kendi küçük parser'ı |
| İkonlar | Lucide (ISC) veya Tabler Icons (MIT) |
| Fontlar | Inter, Source Serif 4, JetBrains Mono, Caveat (OFL); WOFF2 (ekran) + TTF (PDF gömme); lisanslar `licenses/` |
| Arayüz bileşenleri | Radix UI primitives + kendi CSS'i (CSS değişkenleri/tokenlar). Hazır tema kütüphanesi görünümü **kalmamalı** |
| Test | Vitest; kritik akışlar için Playwright (opsiyonel) |

Tamamen çevrimdışı çalışır; hiçbir font, ikon veya kütüphane CDN'den yüklenmez.

## 2. Bağımsız geliştirme ve sonraki entegrasyona hazırlık
**Bağlam (bilgi amaçlı):** Başlatıcı Java tabanlı (Swing + FlatLaf); modülleri **ayrı süreçler** olarak açar. Ortak görünüm: Inter, ortak renkler, açık/koyu tema, diğer modüllere kısayolların bulunduğu üst bant.

**Kurallar:** Başlatıcının/diğer modüllerin koduna erişim yoktur; varsayım yapılmaz, entegrasyon kodu yazılmaz. Uygulama tek başına çalışır, testler bağımsız geçer. Genişleme noktaları:
1. **CLI argümanları:** `--theme=light|dark|system`, `--file=<yol>` (`.taslak` açar), `--settings=<yol>` (dış ayar dosyası). Bilinmeyen argümanlar hatasız yok sayılır.
2. **Tasarım tokenları tek kaynakta:** `style/tokens.ts`; buradan `tokens.json` üretilir. Krom (üst bant, paneller, butonlar, seçim rengi) ve temalar yalnızca buradan beslenir. Diyagram paleti (6.1) bağımsızdır.
3. **`HostSettingsProvider`:** Tema, dil gibi ortak ayarlar. Varsayılan: uygulamanın veri klasöründeki ayar dosyası. `--settings` verilirse dış dosyadan okuyan ikinci uygulama; anahtar eşlemesi yapılandırılabilir.
4. **`ModuleBar`:** Uygulama adı/ikonu + kısayol alanı. Kısayollar `modules.json`'dan: `id`, `ad`, `ikon`, `komut`, `argümanlar`, `çalışma dizini`. Varsayılan liste boş.
5. **`ModuleLauncher`:** Kısayol tıklanınca dış uygulamayı ayrı süreç olarak başlatır (Tauri tarafı; izin verilen komutlar yapılandırmadan). Varsayılan: yapılandırma boşken hiçbir şey yapmaz.
6. **Tek örnek:** Zaten açıkken yeniden çalıştırılırsa yeni pencere açılmaz, mevcut pencere öne gelir; `--file` varsa yeni sekmede açılır.
7. **Taşınabilirlik:** Kurulumsuz tek `.exe`, herhangi bir klasörden; mutlak yol varsayımı yok; veri/ayar yolları tek yerden.
8. **WebView2 kontrolü:** Yoksa anlaşılır Türkçe mesaj.
9. **`INTEGRATION.md`:** exe nasıl üretilir/dosyalar; CLI argümanları ve çıkış kodları; token dosyası yapısı ve kullanım yerleri; genişleme noktaları örnek yapılandırmalarla; veri/ayar klasörleri; başlatıcıya modül ekleme adım adım kontrol listesi. Her fazda güncel.

## 3. Mimari
```
src/
  app/ model/ store/ style/ text/ shapes/ canvas/ connectors/ layout/ library/ export/ ui/
src-tauri/   Dosya I/O, CLI argümanları, tek örnek, modül başlatma, ayar dosyası okuma
```
(app: kabuk, üst bant, mod seçici, i18n · model: Document, Element union, şema sürümü, migrasyon · store: Zustand, komutlar, patch undo/redo · style: tokenlar, palet, temalar, FontRegistry · text: TextLayout (canvas measureText, tek ölçüm kaynağı) · shapes: SAF SVG bileşenleri · canvas: React Flow entegrasyonu, araçlar, snapping · connectors: bağlantı noktaları, ortogonal router, ok uçları · layout: elkjs · library: kütüphane, şablonlar · export: model→SVG, PNG/JPG, PDF · ui: bağlamsal araç çubuğu, inspector, komut paleti, export diyaloğu, başlangıç ekranı)

**Temel kurallar:**
1. Görsel tek kaynaktan: her elementin görünüşü SAF bir SVG React bileşenidir; ekranda düğüm içinde, export'ta `renderToStaticMarkup` ile aynı bileşen.
2. Export SVG'sinde `foreignObject` yok; metinler `<text>/<tspan>`, `TextLayout` satırlarıyla.
3. Tek metin yerleşim motoru: satır kırma bir kez, yüklü fontla `canvas.measureText`, önbellekli; ekran ve export aynı sonucu kullanır.
4. Renkler modelde token (`"blue.fill"`); ham hex yalnızca özel renkte. Tema değişince diyagram uyum sağlar.
5. Her değişiklik bir komut ve tek undo adımı; sürekli işlemler birleştirilir.
6. Element: `id, type, x, y, w, h, rotation, style, z, parentId, groupId, locked` + tipe özgü alanlar.
7. Performans: 1.000+ elementte akıcı pan/zoom; görünür alan dışı düğümleri çizme (onlyRenderVisibleElements), memoize.

## 4. Modlar
Tek sonsuz tuval. Üst çubukta **mod seçici** (Diyagram / Wireframe / Kart) sol kütüphane panelini, varsayılan stilleri ve kısayolları değiştirir; mod elementleri aynı tuvalde bir arada bulunabilir.

### 4.1 Diyagram
- Akış şeması: Başla/Bitir, Süreç, Karar, Girdi/Çıktı, Belge, Çoklu belge, Veritabanı, Alt süreç, Gecikme, Manuel işlem, Hazırlık, Sayfa bağlayıcı
- Genel: Kutu, yuvarlak kutu, elips, üçgen, altıgen, yıldız, bulut, konuşma balonu, yapışkan not, metin, rozet/etiket, tablo, grup kutusu, Frame
- Swimlane: yatay/dikey havuz, kulvar ekle/sil/sırala; kulvara bırakılan şekil çocuğu olur
- Organizasyon/şirket yapısı: kişi kartı (ad, unvan, birim, avatar baş harfleri), şirket/SPV kutusu, pay oranı etiketli bağlantı (`%100`, `%51`)
- Mind map: merkez/dal; Tab alt dal, Enter kardeş; otomatik yerleşim, dallar renk alır
- Sequence: katılımcı/aktör, yaşam çizgisi, senkron/asenkron/dönüş mesajı, aktivasyon kutusu, not, `loop`/`alt` çerçeveleri
- Veri grafikleri: sütun, çubuk, çizgi, alan, pasta, halka; tablo editörü veya Excel/CSV yapıştırma; kendi SVG bileşenleri, PDF'te vektörel
- İkonlar: aranabilir set

### 4.2 Wireframe
Lo-fi, gri tonlu, tek vurgu renkli; metin/durum (seçili, pasif, hata) inspector'dan; **9-slice** boyutlandırma.
Çerçeveler: tarayıcı, telefon, tablet · Navigasyon: navbar, sidebar, sekmeler, breadcrumb, sayfalama, menü · Form: buton (birincil/ikincil/link), metin girişi, textarea, arama, checkbox, radio, toggle, dropdown, slider, tarih seçici · İçerik: başlık, paragraf, liste, tablo, kart, avatar, görsel yer tutucu, ikon, rozet · Geri bildirim: modal, toast/uyarı, ilerleme çubuğu, tooltip

### 4.3 Kart
Kart: başlık, zengin metinli gövde (kalın, italik, altı çizili, madde/numaralı liste, checklist, link), etiket rozetleri, üstte renk şeridi, tarih ve kişi alanları. Sütun (kanban): kartlar sütunlara dizilir, sürükleyerek sıralanır/taşınır. Kartlar oklarla bağlanabilir. Çift tık → TipTap overlay editör; içerik kendi rich-text JSON'unda. Checklist ilerlemesi (`3/5`).

## 5. Bağlayıcılar
- Tipler: düz, dirsekli (ortogonal), eğri (kübik Bézier)
- Uçlar: yok, ok, dolu üçgen, boş üçgen, elmas, boş elmas, daire; başlangıç/bitiş ayrı
- Çizgi: düz, kesikli, noktalı; kalınlık S/M/L
- Yapışma: 4 kenar orta noktası + kenar boyunca serbest konum; mıknatıs; şekil taşınınca ok takip eder
- Akıllı yönlendirme: kendi router'ın (kutuları pay ile şişir, seyrek ortogonal ızgara/görünürlük grafiği üzerinde A*, dönüş cezası); ara segment elle sürüklenebilir
- Ok etiketi (çift tık), ok boyunca kaydırılabilir
- Hover'da bağlantı noktaları; sürükleyerek ok; boş alana bırakınca hızlı şekil seçici

## 6. Tasarım sistemi (KRİTİK)
Sade, rafine, sakin. Varsayılanlarla çizim zaten güzel olmalı. Krom renkleri Bölüm 2'deki token dosyasından.

### 6.1 Renk paleti
- 10 aile: Gri, Mavi, Lacivert, Mor, Pembe, Kırmızı, Turuncu, Sarı, Yeşil, Turkuaz
- Açık ve koyu temada ayrı değerlerle 4 rol: `bg`, `fill`, `stroke`, `text`
- Yumuşak, hafif doygunluğu düşük, uyumlu; neon/saf RGB yok. Her `text`/`fill` çifti WCAG AA ≥ 4.5:1 — birim testiyle doğrula
- Dolgu stilleri: Açık ton (varsayılan), Dolu (stroke zemin + beyaz metin), Yalnızca kenar, Şeffaf
- Metin rengi dolguya göre otomatik (kontrast hesabı)
- Renk seçici: palet ızgarası, "Özel renk" (hex/HSB), son kullanılanlar

### 6.2 Fontlar
- Inter (arayüz+varsayılan), Source Serif 4 (serif), JetBrains Mono (kod), Caveat (el yazısı)
- Paketli; Türkçe karakterler (ç, ğ, ı, İ, ö, ş, ü) eksiksiz — test et. `TextLayout` ölçümden önce `document.fonts.ready` beklemeli
- Büyük/küçük harf: `toLocaleUpperCase('tr-TR')`
- Boyutlar: S 12, M 14 (varsayılan), L 18, XL 24, XXL 32, özel. Ağırlık: Normal, Orta, Kalın. Hizalama: sol/orta/sağ, üst/orta/alt. Satır yüksekliği 1.4
- Metin iç boşluğa göre sarılır; taşarsa şekil (ayarlanabilir) otomatik büyür

### 6.3 Görsel dil
8 px ızgara; köşe yarıçapı 6 px; kenar 1.5 px; gölge yalnızca kart, yapışkan not ve seçim/hover (çok hafif); tek ve tutarlı seçim rengi; tuval: açık temada kırık beyaz + silik nokta ızgarası, koyu temada koyu lacivert-gri.

### 6.4 Etkileşim hissi
- Bağlamsal araç çubuğu (seçimin üstünde yüzen): renk, dolgu stili, font, boyut, hizalama, ok tipi/uçları; ayrıntı sağdaki daraltılabilir inspector'da
- Boş alana çift tık → yuvarlak kutu + yazma modu; seçiliyken yazmaya başlamak metni düzenler; çift tık → düzenle, Esc → çık
- Hızlı ekleme "+": dört kenarda; tıklayınca aynı tip/stilde hizalı ve bağlı yeni şekil; sürüklenirse yön/mesafe kullanıcıdan
- Akıllı hizalama kılavuzları, eşit aralık göstergesi, ızgaraya yapışma (Alt ile geçici kapatma)
- Animasyonlar 120–180 ms ease-out
- Net imleç/hover/tutamaç geri bildirimi
- Stil ile kopyala/yapıştır; stil kopyala/yapıştır (Ctrl+Alt+C / Ctrl+Alt+V)
- Ctrl+D çoğalt, Ctrl+G grupla, Ctrl+Shift+G çöz, oklar 1 px (Shift 8 px)
- Kısayollar: V seç, H el, R kutu, O elips, D karar, A ok, T metin, N not, C kart, P kalem, Space pan, Ctrl+tekerlek zoom, Shift+1 tümünü sığdır
- Komut paleti Ctrl+K
- WebView varsayılanları kapalı: sağ tık menüsü, metin seçimi, dosya sürükle-bırak açma, Ctrl+R/F5 (uygulamanın kendi karşılıkları hariç)

## 7. Otomatik düzenleme
elkjs ile seçili/tüm sayfa. Yön: yukarıdan aşağı, soldan sağa. Akış şeması `layered`; org chart ve mind map `mrtree`. Web Worker'da; tek undo adımı; animasyonlu.

## 8. Şablon galerisi
Başlangıç ekranı: "Boş tuval" (mod seçimiyle), son dosyalar, şablon galerisi (kategori filtresi, arama, küçük resimler; kartlı, koyu temalı). Şablonlar `.taslak` dosyaları; küçük resimler export hattıyla. "Şablon olarak kaydet" (kullanıcı veri klasöründe).
Hazır şablonlar (gerçekçi içerik): **Diyagram:** basit akış şeması, süreç akışı, akış şeması şekil rehberi, swimlane (departmanlar arası onay), mind map, organizasyon şeması, sequence, kullanıcı akışı, şirket/grup yapısı (pay oranlı), proje finansmanı yapısı (SPV, kredi verenler, EPC, O&M, alıcı, teminat akışları), dava/uyuşmazlık süreç akışı. **Wireframe:** giriş ekranı, dashboard, mobil onboarding. **Kart:** kanban panosu, toplantı notu + aksiyon panosu.

## 9. Dışa aktarma
Tek hat: model → SVG string → (SVG | PNG/JPG | PDF).
- Biçimler: PNG, JPG, PDF (SVG sonraki faz). Kapsam: tüm sayfa, seçim, seçili Frame
- Ayarlar: ölçek 1x–4x, kenar boşluğu, arka plan (şeffaf – yalnız PNG; beyaz; tema zemini; özel), ızgara dahil/değil
- PNG/JPG: fontlar gömülü (base64 `@font-face`) SVG → `Image` → ölçekli canvas; JPG 0.92; şeffaflık seçili arka planla doldurulur
- PDF: svg2pdf.js vektörel; fontlar TTF olarak jsPDF'e **gömülür**, metin seçilebilir, Türkçe doğru; sayfa: içeriğe sığdır / A4 / A3 (yatay/dikey)
- Çok sayfalı PDF: her Frame bir sayfa (Faz 7)
- Yazma Tauri tarafında (kaydet diyaloğu + fs). Export ekranla birebir aynı; uyum test edilir.

## 10. Kayıt
`.taslak` = JSON; `schemaVersion` + migrasyon. Gömülü görseller base64. 30 sn'de bir ve kapanışta otomatik kayıt (veri klasöründe kurtarma dosyası); açılışta kurtarma önerisi. Son dosyalar; çok dosya sekmelerde. Kaydedilmemiş değişiklikte kapatma uyarısı.

## 11. Fazlar ve kabul kriterleri
Her fazın sonunda: derle, testleri çalıştır, uygulamayı başlatıp kabulü doğrula, kısa özet yaz, git commit. **Faz bitmeden sonrakine geçme.** Belirsiz kararlar `DECISIONS.md`'ye.

**Faz 0 — İskelet, tasarım sistemi, entegrasyon hazırlığı:** Vite+React+Tauri 2, i18n, tokenlar (`tokens.ts`+`tokens.json`), palet/temalar, font paketleme, `ModuleBar`, boş tuval (pan/zoom, nokta ızgara), Bölüm 2 genişleme noktaları, ilk `INTEGRATION.md`. *Kabul:* `tauri build --no-bundle` exe'si her klasörden kurulumsuz açılır; `--theme=dark` koyu başlar; örnek `modules.json` kısayolu (ör. `notepad.exe`) ayrı süreçte açar; palet kontrast ve Türkçe glif testleri geçer.
**Faz 1 — Temel editör ve export:** genel şekiller, TextLayout, seçme/taşıma/boyutlandırma/döndürme, undo/redo, kopyala/yapıştır, kaydet/aç, bağlamsal araç çubuğu, PNG/JPG/PDF. *Kabul:* "Şirket İşleyişi – Onay Süreci" yazan 10 şekilli çizim üç biçimde ekranla aynı; PDF'te metin seçilebilir, Türkçe doğru.
**Faz 2 — Bağlayıcılar ve akış:** ok tipleri/uçları, yapışma, ortogonal yönlendirme, etiketler, "+", hızlı şekil seçici, hizalama kılavuzları, animasyonlar. *Kabul:* 15 adımlı akış şeması yalnızca klavye ve "+" ile 2 dk altında; şekil taşınınca oklar şekillerin üstünden geçmeden yeniden yönlenir.
**Faz 3 — Diyagram kütüphanesi:** akış şeması seti, swimlane, org/şirket yapısı, mind map, sequence, sol kütüphane (arama + sürükle-bırak), inspector, elkjs otomatik düzenleme. *Kabul:* her kategoriden bir örnek sürükle-bırakla kurulur ve otomatik düzenle ile dizilir.
**Faz 4 — Wireframe:** 4.2'deki tüm bileşenler, 9-slice, durumlar. *Kabul:* giriş ekranı ve dashboard, mobil ve tarayıcı çerçevesinde kurulur, PDF'e aktarılır.
**Faz 5 — Kart:** kartlar, TipTap, checklist, etiketler, sütunlar ve sürükle-sırala, kart bağlama. *Kabul:* 3 sütun/10 kart kanban kaydedilir, açılır, PDF'e aktarılır.
**Faz 6 — Şablonlar ve hız:** başlangıç ekranı, galeri, Bölüm 8 şablonları, "Şablon olarak kaydet", komut paleti, otomatik kayıt/kurtarma. *Kabul:* her şablon açılır, düzenlenir, export edilir.
**Faz 7 — İleri özellikler:** veri grafikleri (tablo editörü + Excel yapıştırma), ikon seti, çok sayfalı PDF, SVG export, metinden diyagram (Mermaid alt kümesi). *Kabul:* Excel'den yapıştırılan 2 sütunluk veriden sütun ve pasta grafik; Mermaid metninden akış şeması.
**Faz 8 (ops.) — Eskiz stili ve serbest kalem:** seed'li deterministik el çizimi görünümü; yumuşatılmış hıza duyarlı kalem.

## 12. Testler
Birim (Vitest): model, geometri (hit-test, bağlantı noktası, router), komutlar/undo, JSON gidiş-dönüş, palet kontrastı, TextLayout. Export: SVG snapshot, `foreignObject` yokluğu. PDF: fontlar gömülü, Türkçe metin çıkarılabilir.

## 13. Çalışma kuralları
- Node.js LTS ve Rust toolchain gerekir; eksikse kur veya kullanıcıya bildir
- Temiz, küçük, belgeli modüller. Kod ve yorumlar İngilizce; kullanıcıya görünen metin i18n dosyasında Türkçe
- `README.md` (kurulum, `npm run tauri dev`, exe üretme, kısayollar, mimari özet), `DECISIONS.md`, `INTEGRATION.md` (her faz sonunda güncel)
- Üçüncü taraf varlık lisansları `licenses/` altında. Whimsical veya başka ürünün logo/ikon/görsel varlıkları **kopyalanmaz**
- Faz 0'dan başla.
