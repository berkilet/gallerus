# Cila Fazı — Diyagram Oluşturucu

Bu dosyayı repo kökünde `POLISH.md` olarak tut. `SPEC.md`, `DECISIONS.md` ve mevcut kod tabanı geçerliliğini korur; bu faz yeni bir özellik fazı değil, kullanıcı deneyimi cilasıdır.

## 0. Bağlam ve hedef

Uygulama Faz 7'ye kadar tamamlandı ve beklentileri karşılıyor. Bu fazda yedi iyileştirme yapılacak. Ortak hedef: Kullanıcı ilk açılıştan itibaren ne yapacağını sormadan anlamalı, sık yaptığı işlemlerde hiçbir şey yoluna çıkmamalı ve uygulamayı kullandıkça keyif almalı.

Referans his: Apple'ın tasarım yaklaşımı. Az ama yerinde. Her yeni öğe bir şey öğretmeli ya da bir adımı kısaltmalı; yalnızca "orada olduğu için" duran hiçbir şey eklenmemeli.

Kapsam dışı: Bağlayıcı yönlendirme ve üst üste binen oklar (ayrıca ele alınacak), Faz 8 (eskiz stili), yeni element türleri, renk paletinde değişiklik.

## 1. Tasarım ilkeleri (tüm maddeler için bağlayıcı)

1. **Önce içerik.** Arayüz, kullanıcının çizimine saygı duyar: hiçbir kontrol kullanıcının üzerinde çalıştığı şekli kapatmaz. Kontroller ihtiyaç anında belirir, iş bitince geri çekilir.
2. **Anlaşılır ama sessiz.** Her kontrol ne yaptığını tek bakışta anlatır: ikon + kısa etiket ya da ipucu (tooltip) + kısayol. Açıklama paragrafı, uyarı kutusu ya da "nasıl kullanılır" metni yoktur; gerekiyorsa tasarım yanlıştır.
3. **Tek birincil eylem.** Her pencerede/panelde görsel olarak tek bir birincil düğme bulunur; Enter onu tetikler, Esc kapatır.
4. **Aşamalı açığa çıkarma.** Sık kullanılan seçenekler görünür, nadir olanlar bir adım geride durur.
5. **Tutarlı hareket.** Animasyonlar 120–200 ms, ease-out; yalnızca `opacity` ve `transform`. Hareket bir durumu açıklamalı (belirme, kaybolma, yer değiştirme), süs olmamalı. `prefers-reduced-motion` açıksa animasyonlar anlık geçişe döner.
6. **Mevcut tasarım sistemi.** Yalnızca `style/tokens.ts` içindeki renk, boşluk, yarıçap ve gölge tokenları kullanılır. Yeni renk eklenmez. Her şey açık ve koyu temada kontrol edilir.
7. **Türkçe mikro metin.** Kısa, cümle düzeninde (yalnızca ilk harf büyük), ünlem işareti yok, teknik jargon yok. Örnek: "Panoya kopyalandı", "Dışa aktar", "Çift tıklayarak başlayın". Tüm metinler i18n dosyalarına (`tr.ts` ve `en.ts`) girer.
8. **Klavye ve erişilebilirlik.** Her yeni kontrol klavyeyle kullanılabilir. Odak halkası yalnızca klavyeyle gezinirken görünür (`:focus-visible`). Tıklama alanları en az 28 px.
9. **Geri bildirim, görünmeyen sonuç için.** Sonucu zaten ekranda görünen bir işlem için bildirim (toast) gösterilmez. Sonucu görünmeyen işlemler (panoya kopyalama gibi) kısa ve sessiz bir bildirimle onaylanır.

## 2. İyileştirmeler (öncelik sırasıyla)

Her madde ayrı bir commit'tir. Sırayla ilerle.

### 2.1 Bağlamsal araç çubuğu çizimi kapatmamalı (en yüksek öncelik)

**Sorun:** `src/ui/ContextToolbar.tsx` çubuğu her zaman seçimin üstüne koyuyor; yalnızca ekranın üst kenarına çarpınca alta alıyor. En sık kullanılan akışta (kutuya yaz → Ctrl+↓ → yeni kutuya yaz) çubuk bir önceki kutunun üstüne oturuyor ve metnini neredeyse tamamen kapatıyor. Aynı çakışma ok etiketleri, oklar, "+" düğmeleri ve döndürme tutamacıyla da oluyor.

**İstenen davranış:**

- **Akıllı yerleşim:** Aday konumlar sırasıyla: seçimin üstü, altı, sağı, solu (her biri seçime yatay/dikey ortalı). Seçilen konum:
  1. Görünür alanın içinde kalmalı (kenarlardan en az 8 px).
  2. Seçimin kendisiyle, "+" hızlı ekleme düğmeleri ve döndürme tutamacıyla çakışmamalı.
  3. Mümkünse başka hiçbir elementle (şekil, ok, ok etiketi) çakışmamalı. Çakışma kontrolü ekran koordinatlarında, görünür elementlerin sınır kutularıyla yapılır.
  4. Hiçbir aday çakışmasızsa, en az alanla çakışan aday seçilir.
- **Kararlılık:** Çubuk aynı seçim boyunca sağa sola zıplamaz. Konum yalnızca seçim değiştiğinde, seçim taşındığında/boyutlandırıldığında (hareket bittikten sonra) veya zoom/pan sonrasında yeniden hesaplanır. Konum değişikliği 120 ms'lik yumuşak bir geçişle olur.
- **Yazarken geri çekilme:** Metin düzenleme sırasında kullanıcı yazmaya başlayınca çubuk 150 ms içinde soluklaşır (opacity ≈ 0) ve tıklamaları engellemez (`pointer-events: none`). Fare hareket ettiğinde ya da yazma 800 ms durduğunda geri gelir.
- **Hareket sırasında gizlenme:** Sürükleme, boyutlandırma ve döndürme sırasında çubuk gizlenir; hareket bitince yeni konumunda belirir.

**Kabul kriterleri:**

- Boş tuvalde: çift tık → "Sözleşme imzalanır" yaz → Ctrl+↓ → "Ödeme yapılır" yaz. Bu akış boyunca çubuk ilk kutunun metninin hiçbir kısmını kapatmaz.
- "Basit akış şeması" şablonunda her şekli tek tek seçtiğinde, çubuk hiçbir ok etiketini ("Evet", "Hayır") ve seçili şeklin "+" düğmelerini kapatmaz.
- Yerleşim fonksiyonu saf (pure) bir fonksiyon olarak yazılır ve birim testleriyle kapsanır: üstte yer var / üst dolu / üst ve alt dolu / ekran kenarı senaryoları.

### 2.2 Panoya kopyala

> Güncelleme: `Ctrl+C` davranışı ve komutun adı ("Görsel olarak kopyala") için `PANO.md` geçerlidir.

**Amaç:** Kullanıcı diyagramı dosyaya kaydetmeden, doğrudan Word, Outlook veya PowerPoint'e yapıştırabilmeli. Bu, günlük kullanımda dışa aktarmadan daha sık kullanılacak.

**İstenen davranış:**

- **Kısayol:** `Ctrl+Shift+C` (çakışma olmadığını doğrula). Ayrıca Dosya menüsünde, komut paletinde ("panoya kopyala", "kopyala görsel") ve dışa aktarma penceresinde ikincil düğme olarak.
- **Kapsam:** Seçim varsa yalnızca seçim (bağlı oklar dahil), yoksa tüm sayfa.
- **Çıktı:** Mevcut model → SVG → raster hattından PNG. Varsayılan ölçek 2x, kenar boşluğu 16 px, beyaz arka plan. Ayarlar dışa aktarma penceresindeki PNG ayarlarından değil, bu sabit ve "her yere yapıştırılabilir" varsayılanlardan gelir.
- **Fiziksel boyut:** PNG'ye ölçekle uyumlu DPI bilgisi yazılır (`pHYs` chunk; 2x için 192 DPI). Amaç: Word'e yapıştırıldığında görselin ekrandaki %100 boyutuyla aynı fiziksel boyutta görünmesi, iki kat büyük görünmemesi. Word, Outlook ve PowerPoint'in panodaki DPI bilgisini dikkate alıp almadığını test et; sonucu `DECISIONS.md`'ye yaz. Bu `pHYs` bilgisi PNG dosya dışa aktarımına da eklenir.
- **Teknik yol:** Önce WebView2'de `navigator.clipboard.write` + `ClipboardItem('image/png')` dene. Çalışmazsa ya da güvenilir değilse Tauri tarafında `tauri-plugin-clipboard-manager` (görsel yazma) kullan. Seçimini ve nedenini `DECISIONS.md`'ye yaz.
- **Geri bildirim:** "Panoya kopyalandı" bildirimi, 1,5 sn, sessiz (ses yok, ikonla birlikte). Hata durumunda: "Panoya kopyalanamadı" ve dışa aktarma penceresini açma önerisi.
- **Mevcut kopyala ile ayrım:** `Ctrl+C` uygulama içi element kopyalama olarak aynen kalır; davranışı değişmez.

**Kabul kriterleri:**

- Windows'ta bir seçim `Ctrl+Shift+C` ile kopyalanıp Word'e, Outlook'ta yeni bir e-postaya ve PowerPoint'e yapıştırılabiliyor; metinler keskin, Türkçe karakterler doğru.
- Seçim yokken tüm sayfa kopyalanıyor.
- Raster ve `pHYs` yazma fonksiyonları birim testleriyle kapsanıyor.

### 2.3 Dışa aktarma penceresi: önizleme ve doğru odak

**Mevcut durum (korunacak):** Ayarlar `localStorage`'da (`taslak.exportSettings`) zaten hatırlanıyor. Bu davranış değişmeyecek.

**İstenen davranış:**

- **Canlı önizleme:** Pencerenin üst kısmında, seçilen ayarlarla sonucun küçük bir önizlemesi. Önizleme mevcut export hattının ürettiği SVG'den çizilir (raster'a çevirmeye gerek yok, hızlı kalmalı); ayar değişince ~150 ms gecikmeyle güncellenir.
  - Şeffaf arka planda ince, silik bir dama deseni gösterilir.
  - Kenar boşluğu önizlemede de görünür.
  - PDF'te sayfa sınırı ve yönü gösterilir; "Çerçeve başına sayfa" seçiliyse ilk sayfa gösterilir ve altında "1 / N" yazar.
- **Çıktı bilgisi:** Önizlemenin altında tek satır, silik metin:
  - PNG/JPG: `2.480 × 1.640 px` (Türkçe binlik ayırıcıyla)
  - PDF: `A4 yatay · 3 sayfa` ya da `İçeriğe sığdır · 1 sayfa`
  - SVG: `Vektör · 1.240 × 820`
- **Odak:** Pencere açıldığında odak "Dışa aktar" düğmesine gider (şu an "Kapat" düğmesine gidiyor ve üzerinde belirgin bir odak halkası görünüyor). Enter dışa aktarır, Esc kapatır.
- **Panoya kopyala:** "Vazgeç"in yanında ikincil düğme olarak (bkz. 2.2).
- **Görsel düzen:** Pencere genişliği önizleme için makul ölçüde artabilir ama sade kalmalı: önizleme üstte, ayarlar altta, düğmeler en altta sağda. Seçenek etiketleri sola hizalı ve aynı hizada kalır.

**Kabul kriterleri:**

- Ölçek 1x → 4x değiştirildiğinde piksel bilgisi anında doğru değeri gösterir; seçim kapsamında yalnızca seçimin ölçüleri hesaplanır.
- 1.000 elementli bir belgede önizleme pencereyi kilitlemez (güncelleme ana iş parçacığını 100 ms'den uzun bloklamaz).
- Pencere klavyeyle (Tab, ok tuşları, Enter, Esc) baştan sona kullanılabilir.

### 2.4 Kısayol rehberi

**İstenen davranış:**

- **Ana giriş noktası: üst çubukta yardım ikonu.** Üst çubuğun sağındaki ikon grubunda (panel ve tema düğmelerinin yanında), aynı boyut ve stilde bir yardım ikonu (Lucide `CircleHelp`). İpucu: "Klavye kısayolları (F1)". Tıklanınca rehber açılır.
- **Diğer girişler:**
  - `F1` tuşu (Windows'taki standart yardım tuşu)
  - Dosya menüsü → "Klavye kısayolları"
  - Komut paleti: "yardım", "kısayollar", "klavye" gibi aramalar ve `/yardım` yazımı rehberi ilk sonuç olarak getirir.
- **Yazı yazmayı asla bölmemeli:** Rehber hiçbir karakter tuşuyla açılmaz. Özellikle `?` tuşu rehberi açmaz; kullanıcı metin yazarken ya da tuvalde `?` yazdığında hiçbir pencere çıkmaz.
- **Görünüm:** Ekranın ortasında, yarı saydam arka planlı sade bir panel. Kısayollar kategorilere ayrılır: Temel, Çizim, Bağlantılar, Düzenleme, Görünüm, Dosya ve mevcut moda özgü kısayollar (Wireframe/Kart). Mevcut modun kategorisi ilk sırada.
- **Tuş görünümü:** Tuşlar küçük "tuş başlığı" (keycap) biçiminde: `Ctrl` `Shift` `E`.
- **Arama:** Panelin üstünde arama kutusu; Türkçe duyarlı ve aksan katlamalı (mevcut `ui/search.ts` kullanılır). Örnek: "kopyala" yazınca hem element hem stil hem panoya kopyalama kısayolları görünür.
- **Tek doğruluk kaynağı:** Kısayollar zaten merkezi bir kayıtta değilse, rehber ve araç ipuçları (tooltip) için tek bir kısayol kaydı oluştur. Rehberdeki her kayıt gerçekten tanımlı bir eyleme karşılık gelmeli; bunu bir birim testi doğrular. README'deki kısayol tablosu bu kayıtla tutarlı hâle getirilir.
- Esc veya panel dışına tıklama kapatır.

**Kabul kriterleri:**

- Rehber; yardım ikonu, F1, Dosya menüsü ve komut paleti ile açılıyor. Bir şekle ya da metin kutusuna `?` yazıldığında rehber açılmıyor (test).
- README'deki tüm kısayollar rehberde var; rehberde olmayan bir kısayol kalmadı.
- Rehberdeki her kayıt tanımlı bir eyleme bağlı (test).
- Rehber açık ve koyu temada okunaklı; 1280×720 ekranda kaydırma gerektirmeden kategoriler arasında gezinilebiliyor ya da kaydırma doğal ve tek yönlü.

### 2.5 Boş tuval ipucu

**İstenen davranış:**

- Sayfada hiç element yokken tuvalin ortasında silik, iki satırlık bir ipucu görünür:
  - Birinci satır (mod'a göre):
    - Diyagram: "Çift tıklayarak başlayın ya da soldan bir şekil sürükleyin"
    - Wireframe: "Soldan bir çerçeve sürükleyerek başlayın"
    - Kart: "C ile kart, S ile sütun ekleyin"
  - İkinci satır (tüm modlarda): `Ctrl` `K` ara · `F1` kısayollar (keycap biçiminde)
- Renk: `text-muted` tonu; yazı boyutu gövde metninden küçük. İkon yok ya da en fazla bir silik ikon.
- İlk element eklenince 150 ms içinde soluklaşarak kaybolur; sayfa tekrar boşalırsa geri gelir.
- `pointer-events: none`: çift tıklama ve diğer tuval etkileşimlerini engellemez.
- Dışa aktarmaya, küçük resimlere ve panoya kopyalamaya hiçbir zaman girmez.
- Başlangıç ekranı açıkken görünmez.

**Kabul kriterleri:**

- Üç modda doğru metin görünüyor; ipucunun tam üstüne çift tıklayınca yine kutu oluşuyor.
- Boş belge dışa aktarıldığında ya da panoya kopyalandığında ipucu çıktıda yok.

### 2.6 Şablonlar ve dosyalar okunabilir zoom'la açılmalı

**Sorun:** `src/canvas/Canvas.tsx` içindeki sığdırma mantığı (`fitBounds`) alt sınır olmadan çalıştığı için uzun şablonlar okunmayan bir zoom'la açılıyor (ör. "Dava / uyuşmazlık süreç akışı" %38).

**İstenen davranış:**

- **Açılış zoom'u:** Şablon ya da dosya açıldığında önce "tümünü sığdır" zoom'u hesaplanır.
  - Bu değer okunabilir alt sınırın (%80) üzerindeyse sığdırılır; ancak %100'ü geçmez (küçük diyagramlar büyütülmez).
  - Altındaysa zoom %80'e sabitlenir ve görünüm akışın başlangıcına hizalanır.
- **Başlangıç noktası:** Akış yönüne göre belirlenir:
  - Yukarıdan aşağı akışlarda içeriğin üst kenarı, yatayda ortalı
  - Soldan sağa akışlarda içeriğin sol kenarı, dikeyde ortalı
  - Mind map'te merkez düğüm ekranın ortasında
  - Kanban'da ilk sütun solda
  - Wireframe'de ilk çerçevenin sol üstü
  - Belirlenemezse içeriğin sol üst köşesi
  - Kenarlarda mevcut sığdırma boşlukları (araç çubuğu ve zoom çubuğu payı) korunur.
- `Shift+1` ("tümünü sığdır") alt sınır olmadan çalışmaya devam eder; kullanıcı isterse yine her şeyi görür.
- **Kısa bir yönlendirme:** Zoom %80'e sabitlendiyse ve içeriğin bir kısmı ekran dışındaysa, zoom çubuğundaki "sığdır" düğmesi ilk açılışta bir kez, 600 ms'lik nazik bir vurguyla dikkat çeker. Metin ya da bildirim yok.

**Kabul kriterleri:**

- 16 şablonun hepsi 1440×900 pencerede açıldığında zoom ≥ %80 ve ilk adım/kök/ilk çerçeve görünür.
- Küçük şablonlar (ör. "Basit akış şeması") hâlâ tamamen ekrana sığıyor ve %100'den büyük açılmıyor.
- Açılış görünümünü hesaplayan fonksiyon saf bir fonksiyon olarak birim testleriyle kapsanıyor.

## 3. Doğrulama

- Her madde için: `npm test`, `npx tsc --noEmit` ve `cargo test` temiz.
- Görsel doğrulama: Tarayıcı modunda (`npm run dev`, `?theme=light` ve `?theme=dark`) Playwright ile ekran görüntüsü al ve kendin incele:
  - 2.1 için yazma akışı ve şablonda seçim senaryosu
  - 2.3 için dışa aktarma penceresi (dört biçim)
  - 2.4 için kısayol rehberi
  - 2.5 için üç modda boş tuval
  - 2.6 için tüm şablonların açılış görünümü
- Görüntülerde çakışma, kırpılma, okunmayan metin ya da tema uyumsuzluğu varsa düzelt, sonra devam et.
- Pano (2.2) Windows'a özgü olduğu için manuel test adımlarını `POLISH.md` sonuna bir kontrol listesi olarak ekle; kullanıcı bunları exe üzerinde doğrulayacak.

## 4. Belgeleme

- `DECISIONS.md`'ye "Cila fazı" başlığı ekle; her kararı mevcut formatta yaz (karar — neden).
- README: kısayol tablosu (tek kayıttan), panoya kopyalama, kısayol rehberi.
- `INTEGRATION.md` yalnızca değişen bir şey varsa güncellenir (ör. yeni bir Tauri eklentisi).

## Ek: Windows'ta panoya kopyalama manuel kontrol listesi (2.2)

Exe üzerinde, "Basit akış şeması" şablonuyla:

- [ ] Hiçbir şey seçili değilken `Ctrl+Shift+C` → "Panoya kopyalandı" bildirimi (yaklaşık 1,5 sn, onay işaretiyle).
- [ ] Word'de boş belgeye `Ctrl+V`: tüm sayfa, beyaz arka planla ve 16 px kenar boşluğuyla geliyor; metinler keskin, Türkçe karakterler (ş, ğ, ı, İ, ö, ü, ç) doğru.
- [ ] Word'de görsele sağ tık → Boyut: genişlik, uygulamada %100 zoom'daki ekran genişliğiyle aynı (iki kat büyük değil). Örn. 400 px genişliğindeki çıktı ≈ 10,6 cm.
- [ ] Tek bir şekil + bağlı olmayan şekil seçiliyken `Ctrl+Shift+C` → Word'e yalnızca seçili şekiller ve aralarındaki oklar geliyor.
- [ ] Outlook'ta yeni e-posta gövdesine `Ctrl+V`: görsel geliyor, boyutu Word'deki ile aynı.
- [ ] PowerPoint'te boş slayta `Ctrl+V`: görsel geliyor, keskin, boyutu doğru.
- [ ] Paint'e `Ctrl+V`: görsel geliyor (Paint piksel boyutunu gösterir; bu beklenen davranış).
- [ ] Dosya menüsü → "Panoya kopyala" ve komut paleti ("panoya", "kopyala görsel") aynı sonucu veriyor.
- [ ] Dışa aktarma penceresi → "Panoya kopyala": seçilen kapsamı (Tüm sayfa / Yalnızca seçim) kopyalıyor, pencere kapanıyor.
- [ ] `Ctrl+C` / `Ctrl+V` uygulama içinde şekil kopyalamaya devam ediyor (pano görseli bundan etkilenmiyor).
- [ ] PNG dışa aktarımı (2x) Word'e "Ekle → Resim" ile eklendiğinde boyutu panodan yapıştırılanla aynı.
