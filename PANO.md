# Düzeltme: Ctrl+C ile Word, Outlook ve PowerPoint'e görsel olarak yapıştırma

Bu, `POLISH.md`'den bağımsız, tek başına uygulanacak bir hata düzeltmesidir. `POLISH.md` §2.2 ("Panoya kopyala") ile çelişen her noktada bu dosya geçerlidir.

## 1. Sorun (kullanıcı tarafından doğrulandı)
`src/canvas/clipboard.ts` içindeki `copyElements`, seçimi sistem panosuna `navigator.clipboard.writeText` ile JSON metni olarak yazıyor. Kullanıcı bir çizim seçip `Ctrl+C`, ardından Word'de `Ctrl+V` yaptığında belgeye şu yapıştırılıyor:

```
{"type":"taslak/elements","elements":[{"id":"e8kpedebz1","type":"shape","shape":"mindRoot", ...
```

Kullanıcı açısından bu bir hata. `Ctrl+C` / `Ctrl+V`, diyagramı başka bir programa almak için herkesin ilk denediği yol. Ayrı bir kısayol ya da menü komutu bu beklentinin yerini tutmaz.

## 2. Önce mevcut durumu kontrol et
`POLISH.md` §2.2 uygulanmış ya da uygulanmakta olabilir. Başlamadan önce kontrol et ve bulduklarını `DECISIONS.md`'ye kısaca yaz:

* `Ctrl+Shift+C` kısayolu ya da "Panoya kopyala" komutu eklendi mi?
* Seçimi/sayfayı PNG'ye çevirip panoya yazan bir fonksiyon var mı?
* PNG'ye `pHYs` (DPI) yazılıyor mu?

Var olan kodu yeniden kullan, aynı işi yapan ikinci bir yol yazma.

## 3. İstenen davranış
### 3.1 Ctrl+C ve Ctrl+X
* `Ctrl+C` seçimi iki şekilde kopyalar:
  1. Uygulama içi: Elementlerin kendisi. Mevcut bellek içi kopya (`elements`) aynen korunur. Uygulama içinde `Ctrl+V` eskisi gibi düzenlenebilir elementleri yapıştırır; sekmeler arası yapıştırma çalışmaya devam eder.
  2. Sistem panosu: Seçimin PNG görseli (bağlı oklar ve etiketler dahil). Word, Outlook, PowerPoint, Teams vb. `Ctrl+V` ile görseli yapıştırır.
* Sistem panosuna artık JSON metin yazılmaz. İç veri kullanıcının göreceği hiçbir yere sızmamalı. Uygulama tek örnek (single instance) olarak çalıştığı ve tüm sekmeler aynı pencerede olduğu için bellek içi kopya yeterli; JSON yansıtmasına gerek yok. Bu yansıtmaya bağlı kod (`mirrored`, `isElementsText`, JSON'dan okuma) gereksiz kalırsa temizlenir; ancak eski sürümden kalma JSON panoda bulunursa yapıştırma hata vermemeli.
* `Ctrl+X` aynı şekilde çalışır: görsel panoya, elementler belleğe, sonra seçim silinir.
* Seçim yokken `Ctrl+C` hiçbir şey yapmaz (mevcut davranış).

### 3.2 Görsel
* Mevcut model → SVG → raster hattından PNG. Ölçek 2x, kenar boşluğu 16 px, beyaz arka plan. Bunlar dışa aktarma penceresinin ayarlarından bağımsız, "her yere yapıştırılabilir" sabit varsayılanlardır.
* Fiziksel boyut: PNG'ye ölçekle uyumlu DPI bilgisi yazılır (`pHYs` chunk; 2x için 192 DPI). Amaç: Word'e yapıştırıldığında görselin, ekrandaki %100 zoom boyutuyla aynı fiziksel boyutta görünmesi (iki kat büyük değil). Aynı bilgi PNG dosya dışa aktarımına da eklenir. Office'in panodaki DPI bilgisini dikkate alıp almadığı `DECISIONS.md`'ye yazılır; doğrulamayı kullanıcı yapacak (bkz. Bölüm 5).

### 3.3 Hız
* Pano yazma işlemi `Ctrl+C` olayı içinde hemen başlatılır (kullanıcı jesti kaybolmasın). PNG üretimi zaman alacağı için `ClipboardItem`'a `Promise<Blob>` verilir; Chromium/WebView2 bunu destekler.
* Kopyalama hiçbir zaman arayüzü dondurmaz.
* Bu yöntem WebView2'de güvenilir çalışmazsa Tauri tarafında `tauri-plugin-clipboard-manager` ile görsel yazılır. Seçimini ve nedenini `DECISIONS.md`'ye yaz; yeni bir eklenti eklenirse `INTEGRATION.md`'yi güncelle.

### 3.4 Yapıştırırken kaynağı ayırt etme
Mevcut `preferSystemText` mantığı şu kurallarla değiştirilir:
* Panoda metin varsa (Excel tablosu, Mermaid, düz metin): Bu her zaman yabancı ve daha yeni içeriktir, çünkü uygulamanın son kopyası panoya metin yazmaz ve önceki pano içeriğinin yerini almıştır. Mevcut akış (grafik, metinden diyagram, metin elementi) aynen çalışır.
* Panoda yalnızca uygulamanın kendi yazdığı görsel varsa: Bellekteki elementler yapıştırılır. "Kendi yazdığı" ayrımı, yazılan görselin boyutu ve özeti (hash) saklanıp karşılaştırılarak yapılır.
* Panoda başka bir uygulamadan gelen görsel varsa: Bellekteki elementler yapıştırılmaz ve hiçbir şey yapılmaz. Dışarıdan görsel yapıştırma ayrı bir özelliktir ve kapsam dışıdır.
* Pano boşsa veya okunamıyorsa: Bellekteki elementler yapıştırılır (mevcut davranış).

### 3.5 Tüm sayfayı kopyalama ve `Ctrl+Shift+C`
* "Görsel olarak kopyala" komutu: Seçim varsa seçimi, yoksa tüm sayfayı görsel olarak panoya kopyalar (elementleri belleğe kopyalamaz). Yeri: Dosya menüsü, komut paleti ("panoya kopyala", "görsel kopyala") ve dışa aktarma penceresinde ikincil düğme.
* `POLISH.md` §2.2 kapsamında `Ctrl+Shift+C` eklendiyse: Kısayol bu komuta bağlı olarak kalabilir, ama artık birincil yol değildir; kısayol rehberinde "Görsel olarak kopyala" adıyla görünür. Eklenmediyse ekleme.

### 3.6 Geri bildirim
* `Ctrl+C` / `Ctrl+X` için bildirim gösterilmez; herkesin bildiği işlemler.
* "Görsel olarak kopyala" komutu "Panoya kopyalandı" bildirimini 1,5 sn gösterir.
* Görsel üretimi başarısız olursa "Görsel panoya kopyalanamadı" gösterilir; uygulama içi kopya yine de çalışır.

## 4. Kabul kriterleri
* Bir seçim `Ctrl+C` ile kopyalanıp Word'de, Outlook'ta yeni bir e-postada ve PowerPoint'te `Ctrl+V` ile görsel olarak yapıştırılıyor; JSON metni hiçbir yerde görünmüyor. Metinler keskin, Türkçe karakterler doğru.
* Not Defteri'ne yapıştırıldığında JSON metni gelmiyor.
* Aynı seçim uygulamada `Ctrl+V` ile düzenlenebilir elementler olarak yapıştırılıyor; başka bir sekmeye de yapıştırılabiliyor; art arda yapıştırmada mevcut 16 px kaydırma çalışıyor.
* Uygulamada `Ctrl+C` yaptıktan sonra Excel'den bir tablo kopyalanıp uygulamada `Ctrl+V` yapılınca grafik oluşuyor; eski elementler gelmiyor.
* Başka bir programdan kopyalanan bir ekran görüntüsü uygulamada `Ctrl+V` yapılınca eski elementleri yapıştırmıyor.
* `Ctrl+C` ile yapıştırılabilir hâle gelme arasında belirgin bir gecikme veya donma yok.
* Stil kopyala/yapıştır (`Ctrl+Alt+C` / `Ctrl+Alt+V`) etkilenmiyor.
* Raster, `pHYs` yazma ve "kendi görselim mi" karar fonksiyonları birim testleriyle kapsanıyor; `npm test`, `npx tsc --noEmit` ve `cargo test` temiz.

## 5. Kullanıcının Windows'ta yapacağı manuel test
Kontrol listesi bu dosyanın sonundadır.

## 6. Belgeleme
* `DECISIONS.md`: "Pano düzeltmesi" başlığı altında kararlar (mevcut format: karar — neden).
* README: `Ctrl+C` ile Office'e görsel yapıştırma ve "Görsel olarak kopyala".
* Kısayol rehberi ve tek kısayol kaydı (varsa) güncellenir.

## Windows kontrol listesi
Sonuçları (özellikle 2. maddedeki boyut) `DECISIONS.md` "Pano düzeltmesi" bölümüne not edin.

- [ ] 1. İki şekil ve bir ok çiz (birine "Çağrı, İşlem, Güneş" gibi Türkçe karakterli metin yaz), üçünü seç, `Ctrl+C`. Bildirim çıkmamalı.
- [ ] 2. Word'de `Ctrl+V` → görsel gelmeli. Boyutu ekrandaki %100 zoom ile yaklaşık aynı olmalı (iki kat büyük değil); metinler keskin, Türkçe karakterler doğru.
- [ ] 3. Outlook'ta yeni e-posta → `Ctrl+V` → görsel gelmeli.
- [ ] 4. PowerPoint'te boş slayt → `Ctrl+V` → görsel gelmeli.
- [ ] 5. Not Defteri → `Ctrl+V` → hiçbir şey ya da boş; JSON gelmemeli.
- [ ] 6. Uygulamada yeni sekme → `Ctrl+V` → düzenlenebilir şekiller gelmeli; ikinci `Ctrl+V` 16 px kaydırılmış bir kopya daha eklemeli.
- [ ] 7. Excel'den 2 sütun × 3 satır kopyala → uygulamada `Ctrl+V` → grafik oluşmalı, eski şekiller gelmemeli.
- [ ] 8. Ekran görüntüsü al (Win+Shift+S) → uygulamada `Ctrl+V` → hiçbir şey eklenmemeli.
- [ ] 9. Seçim yokken Dosya → "Görsel olarak kopyala" → "Panoya kopyalandı"; Word'e tüm sayfa yapışmalı.
- [ ] 10. Bir şekil seç, `Ctrl+X` → şekil silinmeli; Word'e görsel, uygulamaya şekil olarak yapışmalı.
- [ ] 11. `Ctrl+Alt+C` / `Ctrl+Alt+V` ile stil kopyalama eskisi gibi çalışmalı.
- [ ] 12. Büyük bir şablonda (ör. dava süreci) her şeyi seç (`Ctrl+A`), `Ctrl+C` → arayüz donmamalı; birkaç saniye içinde Word'e yapışmalı.
