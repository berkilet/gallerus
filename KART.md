# İyileştirme: Kartların doğrudan düzenlenmesi ve öncelik alanı

`POLISH.md` ve `PANO.md`'den bağımsız, tek başına uygulanacak bir iyileştirmedir. `POLISH.md` Bölüm 1'deki tasarım ilkeleri burada da bağlayıcıdır (az ama yerinde, içerik önce, tek birincil eylem, 120–200 ms hareket, mevcut tokenlar, Türkçe mikro metin).

## 1. Sorun (kullanıcı tarafından bildirildi)
Kart modunda bir kart (ör. kütüphanedeki "Müşteri görüşmesi") tuvalde düzenlenemiyormuş gibi görünüyor:

* Tarihe tıklayınca tarih seçilemiyor.
* Sağdaki baş harfler ("AY") değiştirilemiyor.
* Etiketler ("Öncelikli", "Satış") kartın üzerinden kaldırılamıyor ya da değiştirilemiyor.
* Kartlara öncelik atanamıyor; "Öncelikli" yalnızca sıradan bir etiket.
* Kütüphaneden eklenen kart örnek verilerle dolu ve kırmızı şeritli geliyor; kullanıcı varsayılanın sade olmasını istiyor.

Mevcut durum (kod incelemesi):

* Etiket, tarih, kişi ve şerit alanları `src/ui/Inspector.tsx` içindeki `CardSection`'da zaten düzenlenebiliyor. Ancak bu yalnızca sağ paneldeyken mümkün; kartın üzerinde hiçbir alan tıklanabilir değil. Sorun büyük ölçüde keşfedilebilirlik.
* Model (`src/model/types.ts`): `labels`, `due` (ISO), `assignee`, `stripe` var; öncelik alanı yok.
* `src/library/items.ts` satır ~172: Kütüphane kartı örnek etiketler, tarih, kişi ve `stripe: true` + kırmızı renk ile oluşturuluyor. `src/model/defaults.ts` ise sade bir varsayılan tanımlıyor.

## 2. Hedef
Kullanıcı kartın üzerindeki her bilgiye tıklayarak ulaşabilmeli ve onu değiştirebilmeli; yeni bilgi eklemenin yolu kart seçiliyken kendiliğinden görünmeli. Kart seçili değilken ise yalnızca içerik görünmeli: hiçbir düğme, yer tutucu ya da ipucu olmamalı.

## 3. İstenen davranış
### 3.1 Sade varsayılan
* Kütüphaneden, `C` kısayoluyla, hızlı ekleme "+" ile ya da çift tıklamayla oluşturulan yeni kart: Yalnızca başlık ("Kart başlığı"), gri ton, şerit yok, etiket yok, tarih yok, kişi yok, öncelik yok.
* Kütüphanedeki kart küçük resmi de bu sade görünüme göre güncellenir.
* Şablonlardaki örnek kartlar dolu kalabilir (örnek içerik amaçlı), ama aşağıdaki öncelik alanına geçirilir (bkz. 3.6).

### 3.2 Öncelik alanı (yeni)
* Modele isteğe bağlı `priority` alanı eklenir: `'low' | 'medium' | 'high'` (yoksa öncelik yok). Dosya formatında geriye dönük uyumlu, isteğe bağlı alan; şema sürümü ve migrasyon mevcut düzene göre.
* Etiketler (Türkçe): Düşük, Orta, Yüksek; ayrıca "Öncelik yok".
* Renk önceliği izler: Öncelik atanınca kartın üst şeridi otomatik açılır ve rengini öncelikten alır: Yüksek → kırmızı, Orta → turuncu, Düşük → mavi (palet tokenlarıyla; açık ve koyu temada kontrol et). "Öncelik yok"a dönülünce şerit kapanır ve kart sade görünümüne döner.
* Öncelik göstergesi: Şeride ek olarak alt satırda, tarihin solunda küçük bir bayrak ikonu (Lucide `Flag`), öncelik renginde. İpucu: "Öncelik: Yüksek". Metin etiketi eklenmez (az ama yerinde).
* Manuel şerit: Mevcut "Şerit" ayarı ve kart rengi korunur. Öncelik atanmışsa şerit rengi öncelikten gelir; öncelik yoksa kullanıcının manuel ayarı geçerlidir.

### 3.3 Kartın üzerinde doğrudan düzenleme
Tüm düzenlemeler küçük, kartın yanında açılan popover'larla yapılır (Radix Popover; mevcut stil). Popover dışına tıklama veya Esc kapatır; Enter onaylar. Her değişiklik tek bir undo adımıdır.

* Tarih: Tarihe tıklanınca tarih seçici açılır.
  * Türkçe takvim (Pazartesi ile başlayan hafta, Türkçe ay ve gün adları); "Bugün" ve "Tarihi kaldır" eylemleri.
  * Klavyeyle de girilebilir (`gg.aa.yyyy`).
  * Gösterim mevcut biçimde kalır: `14.03.2025`.
* Kişi (baş harfler): Avatara tıklanınca küçük bir popover açılır: ad soyad alanı (mevcut değer seçili gelir) ve "Kişiyi kaldır".
  * Baş harfler addan Türkçe kurallarla türetilir: `toLocaleUpperCase('tr-TR')`; örn. "ilker şahin" → "İŞ".
  * Avatarın üzerine gelince tam ad ipucu olarak görünür.
  * Varsayılan avatar rengi sade (gri tonu); öncelik rengini almaz.
  * Popover, belgedeki diğer kartlarda kullanılmış kişi adlarını öneri olarak listeler.
* Etiketler:
  * Etikete tıklanınca popover: ad alanı, renk seçimi (mevcut 10 tonluk palet, küçük renk noktaları hâlinde) ve "Etiketi kaldır".
  * Kart seçiliyken bir etiketin üzerine gelince sağında küçük bir "×" belirir; tıklayınca etiket doğrudan kaldırılır.
  * Belgede daha önce kullanılmış etiketler öneri olarak listelenir ve aynı renkleriyle gelir. Böylece "Satış" her kartta aynı renkte kalır.
* Başlık ve gövde: Mevcut davranış korunur (çift tık / yazmaya başlama ile düzenleme).
* Kart seçili değilken tarih, avatar ve etiketlere tıklamak önce kartı seçer; popover ikinci tıklamada açılır. Böylece tuvalde gezinirken popover'lar istem dışı açılmaz. Kart zaten seçiliyse popover tek tıkla açılır.

### 3.4 Boş alanları ekleme
* Kart seçiliyken, alt satırda yalnızca eksik olan alanlar için silik ekleme düğmeleri belirir: `Etiket`, `Tarih`, `Kişi`, `Öncelik`. Her biri küçük bir ikon ve kısa metin, `text-muted` tonunda.
* Seçim kalkınca bu düğmeler 150 ms'de soluklaşarak kaybolur.
* Bu düğmeler hiçbir zaman dışa aktarmaya, panoya kopyalanan görsele ya da küçük resimlere girmez. Kart yüksekliğini değiştirmez; kartın alt kenarının hemen altında, kartın dışında, kartla hizalı bir satır olarak çizilir. Böylece seçim değişince kart zıplamaz.

### 3.5 Bağlamsal araç çubuğu
Bir kart (veya birden çok kart) seçiliyken bağlamsal araç çubuğunda karta özgü dört ikon düğme bulunur: Öncelik, Etiket, Tarih, Kişi. Her biri ilgili popover'ı açar.

* Çoklu seçimde değişiklik tüm seçili kartlara uygulanır. Etiket ekleme mevcut etiketleri silmez; zaten varsa ikinci kez eklemez.
* Öncelik açılır menüsünde renkli bayraklar ve kısayol ipuçları gösterilir.

### 3.6 Kısayollar ve şablonlar
* Kart seçiliyken: `1` Düşük, `2` Orta, `3` Yüksek, `0` öncelik yok. Yalnızca metin düzenleme dışında çalışır. Kısayol kaydına (varsa) ve kısayol rehberine eklenir.
* Kanban ve toplantı notu şablonlarında "Acil" / "Öncelikli" anlamına gelen etiketler `priority: 'high'` alanına çevrilir ve etiket kaldırılır; elle kırmızı şerit verilmiş kartlar da aynı şekilde önceliğe çevrilir. Diğer etiketler aynen kalır.
* Eski dosyalar otomatik dönüştürülmez: Kullanıcının kendi "Acil" etiketi etiket olarak kalır.

### 3.7 Inspector
`CardSection` yerinde kalır ve yeni öncelik alanını da içerir; ama artık tek düzenleme yolu değildir. Inspector ile kart üzerindeki popover'lar aynı komutları kullanır.

## 4. Kabul kriterleri
* Kütüphaneden yeni bir kart eklendiğinde yalnızca "Kart başlığı" görünür; şerit, etiket, tarih, kişi ve öncelik yoktur.
* Kart seçiliyken alt satırda yalnızca eksik alanlar için ekleme düğmeleri görünür; seçim kalkınca kaybolur. Dışa aktarılan PNG/PDF'te ve panoya kopyalanan görselde bu düğmeler yoktur.
* Seçili bir kartta tarihe tek tıkla Türkçe tarih seçici açılır, tarih değiştirilebilir ve kaldırılabilir.
* Avatara tıklanınca ad değiştirilebilir; "ilker şahin" girilince avatarda "İŞ" görünür; üzerine gelince tam ad görünür.
* Bir etiket kartın üzerinden yeniden adlandırılabilir, rengi değiştirilebilir ve "×" ile kaldırılabilir.
* Belgede başka bir kartta kullanılmış "Satış" etiketi, yeni bir kartta önerilir ve aynı renkle eklenir.
* Öncelik "Yüksek" yapılınca kırmızı şerit ve kırmızı bayrak görünür; "Öncelik yok"a dönülünce kart sade görünüme döner. `1`/`2`/`3`/`0` kısayolları çalışır.
* Üç kart birlikte seçilip öncelik "Orta" yapılınca üçü de turuncu şerit alır; tek undo ile üçü birden geri alınır.
* Seçili olmayan bir kartın tarihine tıklamak yalnızca kartı seçer; popover açılmaz.
* Eski bir `.taslak` dosyası (öncelik alanı olmadan) sorunsuz açılır ve aynı görünür.
* Yeni saf fonksiyonlar (baş harf türetme, öncelik → renk, etiket önerileri, şablon dönüşümü) birim testleriyle kapsanır; `npm test`, `npx tsc --noEmit` temiz.

## 5. Görsel doğrulama
Tarayıcı modunda (`npm run dev`, `?theme=light` ve `?theme=dark`) Playwright ile şu ekran görüntülerini al ve kendin incele:

* Sade yeni kart (seçili ve seçili değil)
* Seçili kartta eksik alan düğmeleri
* Tarih, kişi ve etiket popover'ları
* Üç öncelik seviyesindeki kartlar
* Kanban şablonu

Çakışma, kırpılma, okunmayan metin ya da tema uyumsuzluğu varsa düzelt.

## 6. Belgeleme
* `DECISIONS.md`: "Kart düzenleme" başlığı altında kararlar (mevcut format: karar — neden).
* README: Kart düzenleme ve öncelik kısayolları.
