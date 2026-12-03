Düzeltme: Açık temada açılış ekranı ve güncel tarihler
Bu dosyayı repo kökünde `TARIH.md` olarak tut. `POLISH.md`, `PANO.md` ve `KART.md`'den bağımsız, tek başına uygulanacak bir düzeltmedir. `POLISH.md` Bölüm 1'deki tasarım ilkeleri burada da bağlayıcıdır.
1. Açılış ekranı temayı izlemeli
Sorun (kullanıcı tarafından bildirildi): Açık temada üst çubuk ve sekme çubuğu açık renkte, ama hemen altındaki açılış ekranı (şablon galerisi) koyu kalıyor. Bu, iki ayrı uygulama yan yana duruyormuş gibi kötü bir görüntü oluşturuyor.
Neden: `src/app/StartScreen.tsx` içinde galeri bilinçli olarak her zaman koyu (`DARK_VARS`, `data-theme="dark"`). Bu karar (SPEC 8) artık geçerli değil.
İstenen davranış:

* Açılış ekranı uygulamanın aktif temasını izler: açık temada açık, koyu temada koyu. `DARK_VARS` ve sabit `data-theme="dark"` kaldırılır; renkler tema tokenlarından gelir.
* Açık temada:
   * Zemin, tuval zemini ile aynı ton (kırık beyaz).
   * Şablon kartları beyaz yüzey, ince kenarlık ve çok hafif gölgeyle ayrışır.
   * Kategori filtreleri, arama kutusu ve "Yeni başla" kutuları mevcut açık tema bileşenleriyle aynı görünür.
* Küçük resimler her iki temada da beyaz zemin üzerinde açık temada çizilmeye devam eder (mevcut davranış); koyu temada küçük resim çerçevesi yumuşak kenarlıkla zeminden ayrılır.
* Tema değiştirildiğinde açılış ekranı da geçişli olarak (150 ms) değişir; sayfa yeniden yüklenmez.
* `DECISIONS.md`'deki "galeri her zaman koyu" kararı güncellenir (yeni karar ve nedeni).

Kabul kriterleri:

* `?theme=light` ile açılışta üst çubuk, sekme çubuğu ve açılış ekranı arasında koyu/açık kırılması yok.
* `?theme=dark` ile görünüm bugünkü hâliyle aynı ya da daha iyi.
* Uygulama açıkken tema düğmesiyle geçiş yapıldığında açılış ekranı da değişiyor.

2. Tarihler her zaman güncel olmalı
Sorun (kullanıcı tarafından bildirildi): Uygulamadaki takvim ve tarih içeren öğeler 2025'te kalmış. Kod incelemesi, örnek tarihlerin sabit yazıldığını gösteriyor:

* `src/model/wireframe.ts`: Wireframe tarih seçicisi varsayılan metni `12.03.2025`.
* `src/library/items.ts`: Wireframe tablosunda `12.03.2025`, `10.03.2025`; kütüphane kartında `2025-03-14`.
* `src/templates/definitions.ts`: Dava tablosunda 2024–2025 dosya numaraları ve 2025 ile 2027 arası karışık tarihler; kanban ve toplantı şablonlarında sabit 2027 tarihleri.

Sabit yazılan her tarih, sonunda geçmişte kalacak. İstenen: Uygulamanın gösterdiği her örnek tarih, bugünün tarihine göre hesaplanmalı.
2.1 Tek tarih yardımcısı

* `src/model/dates.ts` (veya mevcut uygun bir modül) içinde tek bir kaynak:
   * `today()`: Sistem saatinden bugünün tarihi. İnternet gerekmez.
   * `addDays(base, n)`, `addMonths(base, n)`
   * `toIso(date)` → `YYYY-MM-DD`; `formatTr(date)` → `gg.aa.yyyy`
   * `currentYear()`
* Testlerde zaman `vi.setSystemTime` ile dondurulabilmeli.

2.2 Örnek içerik bugüne göre üretilir

* Kütüphane öğeleri ve şablonlar tarihleri oluşturulma anında hesaplar; modül yüklenirken değil. Uygulama gece yarısını geçerek açık kalsa bile yeni eklenen öğe o günün tarihini alır.
* Kural: Yakın gelecekteki işler `today() + 1…14 gün`, geçmiş olaylar `today() − 1…60 gün`. Mevcut şablonlardaki tarihlerin birbirine göre sırası ve anlamı korunur (ör. "duruşma", "bilirkişi raporuna itiraz"dan sonra geliyorsa yine sonra gelir).
* Dosya ve esas numaraları (ör. `2025/112`) da yıla göre hesaplanır: bu yıl ve önceki yıl (`${currentYear()}/112`, `${currentYear() - 1}/451`).
* Wireframe tarih seçicisi: Varsayılan metin bugünün tarihidir (`gg.aa.yyyy`).
* Wireframe tablosu: Tarih sütunu son birkaç günün tarihleriyle dolar.
* Küçük resimler de aynı fonksiyonlarla üretilir; tarihler önizlemede de güncel görünür.
* Kullanıcının kaydettiği belgelerdeki tarihler asla değiştirilmez; bu kural yalnızca yeni oluşturulan örnek içerik içindir.

2.3 Takvim (tarih seçici) davranışı
Bu bölüm, uygulamadaki tüm tarih seçicileri kapsar: kart tarihi (`KART.md` §3.3) ve wireframe tarih seçicisi.

* Tek ortak bileşen: Tüm tarih seçiciler aynı `DatePicker` bileşenini kullanır. `KART.md` daha önce uygulandıysa onun tarih seçicisi bu bileşene dönüştürülür; uygulanmadıysa bu bileşen burada oluşturulur ve `KART.md` onu kullanır.
* Açılış ayı: Değer varsa o ay, yoksa bugünün ayı açılır. Hiçbir yerde sabit bir yıl veya ay ile başlamaz.
* Bugün: Bugünün tarihi takvimde ince bir halkayla belirtilir; "Bugün" düğmesi tek tıkla bugünü seçer.
* Yıllar arası hızlı geçiş: Başlıktaki ay/yıl metnine tıklanınca ay ve yıl seçimi açılır. Yıl aralığında sabit bir üst veya alt sınır yoktur; liste bugünün yılı etrafında oluşturulur ve gerektikçe genişler.
* Türkçe: Pazartesi ile başlayan hafta, Türkçe ay ve gün adları, `gg.aa.yyyy` biçiminde klavyeyle giriş.
* Wireframe tarih seçicisi (`datepicker` bileşeni): Seçiliyken metnine tıklanınca aynı takvim açılır; seçilen tarih bileşenin metnine `gg.aa.yyyy` olarak yazılır. Kullanıcı metni elle de düzenleyebilir (serbest metin kalır).

2.4 Gerilemeyi önleyen test

* Kaynak kodda (`src/library`, `src/templates`, `src/model` altında, test dosyaları hariç) sabit bir tarih (`20xx-aa-gg`, `gg.aa.20xx`) ya da sabit yıllı bir dosya numarası (`20xx/nnn`) bulunmadığını doğrulayan bir birim testi ekle. Bilinçli bir istisna gerekiyorsa açıklamalı bir izin listesiyle yap.

Kabul kriterleri:

* Sistem saati `2027-01-05` olarak dondurulduğunda: Kanban şablonundaki tarihler Ocak 2027'ye göre, dava tablosundaki dosya numaraları `2027/…` ve `2026/…`, wireframe tarih seçicisi `05.01.2027` gösterir.
* Aynı test `2031-06-10` ile çalıştırıldığında tüm örnek tarihler 2031 yılına göre üretilir.
* Kart ve wireframe tarih seçicisi değer yokken bugünün ayıyla açılır; "Bugün" düğmesi çalışır; birkaç tıkla 5 yıl ileri ve geri gidilebilir.
* Sabit tarih testi geçer.
* Var olan bir `.taslak` dosyası açıldığında içindeki tarihler değişmez.
* `npm test`, `npx tsc --noEmit` temiz.

3. Görsel doğrulama
Tarayıcı modunda (`npm run dev`, `?theme=light` ve `?theme=dark`) Playwright ile ekran görüntüsü al ve kendin incele:

* Her iki temada açılış ekranı
* Kanban ve dava şablonları
* Açık durumdaki tarih seçici (kart ve wireframe)

Çakışma, okunmayan metin ya da tema uyumsuzluğu varsa düzelt.
4. Belgeleme
`DECISIONS.md`'ye "Tarih ve tema düzeltmesi" başlığı altında kararları yaz (mevcut format: karar — neden).
