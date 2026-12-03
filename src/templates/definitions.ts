/**
 * Built-in templates (SPEC 8) with realistic Turkish content. `npm run templates` (a Vitest task) turns these
 * builders into ordinary `.taslak` files in src/templates/files; the app only ships those files. Dates and case
 * numbers come from `sample` (relative to today; see sampleDates.ts), never written out.
 */
import type { ShapeElement, TaslakDocument } from '../model/types';
import type { Hue } from '../style/palette';
import { arrange, arrangeMind, Builder, bullets, hue, para, todo } from './builder';
import { sample } from './sampleDates';

export interface TemplateDef {
  id: string;
  build(): Promise<TaslakDocument>;
}

const D = (title: string) => ({ title, category: 'diagram' as const, mode: 'diagram' as const });
const W = (title: string) => ({ title, category: 'wireframe' as const, mode: 'wireframe' as const });
const K = (title: string) => ({ title, category: 'card' as const, mode: 'card' as const });

// Decision branches in top-down flows: "yes" continues downwards, "no" leaves to the right.
const yes = { text: 'Evet', start: { side: 'bottom' as const } };
const no = { text: 'Hayır', start: { side: 'right' as const } };

// ---------------------------------------------------------------- Diagrams

async function simpleFlow() {
  const b = new Builder('basit-akis');
  const start = b.shape('pill', 0, 0, 'Başla');
  const receive = b.shape('rect', 0, 0, 'Başvuru alınır');
  const check = b.shape('diamond', 0, 0, 'Belgeler tam mı?', hue('orange'));
  const missing = b.shape('rect', 0, 0, 'Eksik belgeler istenir', hue('red'));
  const review = b.shape('rect', 0, 0, 'Başvuru incelenir');
  const end = b.shape('pill', 0, 0, 'Bitir');
  b.link(start, receive);
  b.link(receive, check);
  b.link(check, review, yes);
  b.link(check, missing, no);
  b.link(missing, receive, { start: { side: 'top' }, end: { side: 'right' } });
  b.link(review, end);
  return arrange(b.doc(D('Basit akış şeması')));
}

async function processFlow() {
  const b = new Builder('surec-akisi');
  const s = b.shape('pill', 0, 0, 'Satın alma talebi');
  const form = b.shape('parallelogram', 0, 0, 'Talep formu doldurulur', hue('purple'));
  const budget = b.shape('diamond', 0, 0, 'Bütçe uygun mu?', hue('orange'));
  const reject = b.shape('rect', 0, 0, 'Talep reddedilir', hue('red'));
  const offers = b.shape('rect', 0, 0, 'En az üç teklif toplanır');
  const pick = b.shape('rect', 0, 0, 'Tedarikçi seçilir');
  const contract = b.shape('document', 0, 0, 'Sözleşme imzalanır', hue('gray'));
  const order = b.shape('rect', 0, 0, 'Sipariş verilir');
  const deliver = b.shape('rect', 0, 0, 'Teslimat kontrol edilir');
  const db = b.shape('cylinder', 0, 0, 'ERP kaydı');
  const pay = b.shape('rect', 0, 0, 'Fatura onaylanır ve ödenir', hue('green'));
  const end = b.shape('pill', 0, 0, 'Süreç tamamlandı');
  b.link(s, form);
  b.link(form, budget);
  b.link(budget, offers, yes);
  b.link(budget, reject, no);
  b.link(offers, pick);
  b.link(pick, contract);
  b.link(contract, order);
  b.link(order, deliver);
  b.link(deliver, db, { style: { stroke: 'dashed' } });
  b.link(deliver, pay);
  b.link(pay, end);
  return arrange(b.doc(D('Süreç akışı')));
}

async function shapeGuide() {
  const b = new Builder('sekil-rehberi');
  b.text(0, 0, 'Akış şeması şekil rehberi', { fontSize: 24, fontWeight: 700, align: 'left' }, 640);
  const items: [ShapeElement['shape'], string, string, Hue][] = [
    ['pill', 'Başla / Bitir', 'Sürecin başladığı ve bittiği nokta', 'green'],
    ['rect', 'Süreç', 'Yapılan bir iş veya adım', 'blue'],
    ['diamond', 'Karar', 'Evet / hayır gibi dallanma', 'orange'],
    ['parallelogram', 'Girdi / Çıktı', 'Veri girişi veya rapor', 'purple'],
    ['document', 'Belge', 'Üretilen veya kullanılan tek belge', 'gray'],
    ['documents', 'Çoklu belge', 'Birden fazla belge', 'gray'],
    ['cylinder', 'Veritabanı', 'Kayıtların tutulduğu sistem', 'teal'],
    ['subprocess', 'Alt süreç', 'Başka yerde tanımlı süreç', 'blue'],
    ['delay', 'Gecikme', 'Bekleme süresi', 'yellow'],
    ['manualOp', 'Manuel işlem', 'Elle yapılan iş', 'teal'],
    ['hexagon', 'Hazırlık', 'Ön hazırlık adımı', 'navy'],
    ['ellipse', 'A', 'Sayfa bağlayıcı: akış başka yerde devam eder', 'blue'],
  ];
  items.forEach(([kind, title, desc, color], i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = col * 232;
    const y = 72 + row * 176;
    const sh = kind === 'ellipse' ? b.shape(kind, x + 56, y, title, { w: 48, h: 48, style: { color, fontWeight: 700 } }) : b.shape(kind, x, y, title, { w: 160, h: 80, style: { color } });
    b.text(x, sh.y + Math.max(sh.h, 80) + 12, desc, { fontSize: 12, color: 'gray', align: 'left' }, 184);
  });
  return b.doc(D('Akış şeması şekil rehberi'));
}

async function swimlane() {
  const b = new Builder('swimlane');
  const lanes = ['Talep eden birim', 'Hukuk', 'Finans', 'Yönetim'];
  const LANE = 150;
  const COL = 220;
  const pool = b.shape('pool', 0, 0, 'Departmanlar arası onay süreci', {
    w: 100 + 7 * COL,
    h: lanes.length * LANE,
    lanes: lanes.map((title, i) => ({ id: `swimlane-lane${i}`, title, size: LANE })),
  });
  const mk = (lane: number, col: number, kind: ShapeElement['shape'], text: string, color?: Hue) => {
    const el = b.shape(kind, 0, 0, text, { w: kind === 'diamond' ? 176 : 160, ...(color ? hue(color) : {}) });
    el.x = 96 + col * COL + Math.round((176 - el.w) / 2);
    el.y = lane * LANE + Math.round((LANE - el.h) / 2);
    el.parentId = pool.id;
    return el;
  };
  const a = mk(0, 0, 'pill', 'Talep oluşturulur', 'green');
  const c = mk(1, 1, 'rect', 'Sözleşme taslağı incelenir');
  const d = mk(1, 2, 'diamond', 'Hukuken uygun mu?', 'orange');
  const r = mk(0, 2, 'rect', 'Talep revize edilir', 'red');
  const f = mk(2, 3, 'rect', 'Bütçe ve ödeme planı kontrol edilir');
  const g = mk(3, 4, 'diamond', 'Onaylandı mı?', 'orange');
  const rej = mk(0, 4, 'rect', 'Ret gerekçesi bildirilir', 'red');
  const sg = mk(3, 5, 'rect', 'İmza yetkilisi imzalar', 'green');
  const e = mk(0, 6, 'pill', 'Talep edene bildirilir', 'green');
  const R = { side: 'right' as const };
  const L = { side: 'left' as const };
  const T = { side: 'top' as const };
  const B = { side: 'bottom' as const };
  b.link(a, c, { start: B, end: L });
  b.link(c, d, { start: R, end: L });
  b.link(d, f, { text: 'Evet', start: B, end: L });
  b.link(d, r, { text: 'Hayır', start: T, end: B });
  b.link(r, c, { start: L, end: T });
  b.link(f, g, { start: B, end: L });
  b.link(g, sg, { text: 'Evet', start: R, end: L });
  b.link(g, rej, { text: 'Hayır', start: T, end: B });
  b.link(sg, e, { start: T, end: B });
  return b.doc(D('Swimlane: departmanlar arası onay'));
}

function mindNode(b: Builder, parent: ShapeElement, text: string, color: Hue): ShapeElement {
  const n = b.shape('mind', parent.x + parent.w + 64, parent.y, text, { style: { color } });
  b.link(parent, n, { routing: 'curve', role: 'mind', endCap: 'none', start: { side: 'right' }, end: { side: 'left' }, style: { color, strokeWidth: 1.5 } });
  return n;
}

async function mindMap() {
  const b = new Builder('mind-map');
  const root = b.shape('mindRoot', 0, 0, 'Yeni ofis açılışı');
  const tree: [string, Hue, string[]][] = [
    ['Mekân', 'blue', ['Konum seçimi', 'Kira sözleşmesi', 'Tadilat']],
    ['Ekip', 'green', ['Ofis müdürü', 'İşe alım takvimi']],
    ['Bütçe', 'orange', ['Kuruluş giderleri', 'Aylık sabit giderler']],
    ['Teknoloji', 'purple', ['Ağ ve güvenlik', 'Donanım', 'Yazılım lisansları']],
    ['Duyuru', 'pink', ['Müşterilere bilgilendirme', 'Açılış etkinliği']],
  ];
  for (const [t, color, kids] of tree) {
    const n = mindNode(b, root, t, color);
    for (const k of kids) mindNode(b, n, k, color);
  }
  const doc = b.doc(D('Mind map'));
  return arrangeMind(doc, root.id);
}

async function orgChart() {
  const b = new Builder('organizasyon');
  const p = (text: string, color: Hue = 'blue') => b.shape('person', 0, 0, text, hue(color));
  const chair = p('Selin Arslan\nYönetim Kurulu Başkanı\nYönetim Kurulu', 'navy');
  const ceo = p('Murat Demir\nGenel Müdür\nGenel Müdürlük', 'navy');
  const legal = p('Ayşe Yılmaz\nHukuk Direktörü\nHukuk', 'purple');
  const fin = p('Kerem Aydın\nFinans Direktörü\nFinans', 'green');
  const ops = p('Elif Kaya\nOperasyon Direktörü\nOperasyon', 'orange');
  const reports: [ShapeElement, string, Hue][] = [
    [legal, 'Can Öztürk\nKıdemli Avukat\nSözleşmeler', 'purple'],
    [legal, 'Deniz Şahin\nUyum Uzmanı\nUyum', 'purple'],
    [fin, 'Burak Çelik\nMuhasebe Müdürü\nMuhasebe', 'green'],
    [ops, 'Zeynep Koç\nSatın Alma Müdürü\nSatın Alma', 'orange'],
    [ops, 'Emre Yıldız\nBT Müdürü\nBilgi Teknolojileri', 'orange'],
  ];
  const line = { endCap: 'none' as const };
  b.link(chair, ceo, line);
  for (const d of [legal, fin, ops]) b.link(ceo, d, line);
  for (const [m, t, c] of reports) b.link(m, p(t, c), line);
  return arrange(b.doc(D('Organizasyon şeması')));
}

async function sequence() {
  const b = new Builder('sequence');
  const user = b.shape('actor', 0, 0, 'Kullanıcı');
  const app = b.shape('participant', 0, 0, 'Web uygulaması');
  const sign = b.shape('participant', 0, 0, 'E-imza servisi');
  const archive = b.shape('participant', 0, 0, 'Arşiv');
  const msgs: [ShapeElement, ShapeElement, string, Parameters<Builder['link']>[2]?][] = [
    [user, app, 'Sözleşmeyi imzala'],
    [app, sign, 'İmza isteği (belge özeti)'],
    [sign, user, 'Doğrulama kodu (SMS)', { endCap: 'arrow' }],
    [user, sign, 'Kodu gir'],
    [sign, app, 'İmzalı belge', { endCap: 'arrow', style: { stroke: 'dashed' } }],
    [app, archive, 'Belgeyi sakla', { endCap: 'arrow' }],
    [app, user, 'İmza tamamlandı', { endCap: 'arrow', style: { stroke: 'dashed' } }],
  ];
  msgs.forEach(([from, to, text, extra], i) => {
    const t = (100 + i * 56) / 400;
    const right = to.x >= from.x;
    b.link(from, to, { routing: 'straight', endCap: 'triangle', text, ...extra, start: { side: right ? 'right' : 'left', t }, end: { side: right ? 'left' : 'right', t } });
  });
  // order the participants left to right before laying out
  [user, app, sign, archive].forEach((e, i) => (e.x = i * 240));
  return arrange(b.doc(D('Sequence diyagramı')));
}

async function userFlow() {
  const b = new Builder('kullanici-akisi');
  const COL = 240;
  const ROW = 150;
  const at = (kind: ShapeElement['shape'], col: number, row: number, text: string, color?: Hue) => {
    const el = b.shape(kind, 0, 0, text, color ? hue(color) : {});
    el.x = col * COL + Math.round((176 - el.w) / 2);
    el.y = row * ROW + Math.round((96 - el.h) / 2);
    return el;
  };
  const open = at('pill', 0, 0, 'Uygulama açılır');
  const logged = at('diamond', 0, 1, 'Oturum açık mı?', 'orange');
  const login = at('rect', 1, 1, 'Giriş ekranı', 'purple');
  const signup = at('rect', 2, 1, 'Kayıt formu', 'purple');
  const verify = at('rect', 2, 2, 'E-posta doğrulama', 'purple');
  const home = at('rect', 1, 3, 'Ana sayfa', 'green');
  const search = at('rect', 1, 4, 'Dosya arama');
  const detail = at('rect', 2, 4, 'Dosya ayrıntısı');
  const share = at('rect', 2, 5, 'Paylaşım ve yorum');
  const S = (side: 'top' | 'right' | 'bottom' | 'left') => ({ side });
  b.link(open, logged, { start: S('bottom'), end: S('top') });
  b.link(logged, home, { text: 'Evet', start: S('bottom'), end: S('left') });
  b.link(logged, login, { text: 'Hayır', start: S('right'), end: S('left') });
  b.link(login, signup, { text: 'Hesabım yok', start: S('right'), end: S('left') });
  b.link(signup, verify, { start: S('bottom'), end: S('top') });
  b.link(verify, home, { start: S('bottom'), end: S('right') });
  b.link(login, home, { text: 'Giriş başarılı', start: S('bottom'), end: S('top') });
  b.link(home, search, { start: S('bottom'), end: S('top') });
  b.link(search, detail, { start: S('right'), end: S('left') });
  b.link(detail, share, { start: S('bottom'), end: S('top') });
  return b.doc(D('Kullanıcı akışı'));
}

async function groupStructure() {
  const b = new Builder('grup-yapisi');
  const c = (text: string, tag?: string, color: Hue = 'navy') => b.shape('company', 0, 0, text, { tag, style: { color } });
  const owner = b.shape('person', 0, 0, 'Ahmet Yalçın\nNihai ortak\nGerçek kişi', hue('gray'));
  const holding = c('Anadolu Holding A.Ş.');
  const energy = c('Anadolu Enerji A.Ş.', undefined, 'teal');
  const logi = c('Anadolu Lojistik A.Ş.', undefined, 'blue');
  const foreign = c('Nordic Partners GmbH', 'Yabancı', 'gray');
  const wind = c('Rüzgâr Enerji Üretim A.Ş.', 'SPV', 'teal');
  const solar = c('Güneş Enerji Üretim A.Ş.', 'SPV', 'teal');
  const port = c('Liman İşletme Ltd. Şti.', undefined, 'blue');
  const share = (from: ShapeElement, to: ShapeElement, pct: string) => b.link(from, to, { role: 'ownership', text: pct, endCap: 'triangle' });
  share(owner, holding, '%100');
  share(holding, energy, '%100');
  share(holding, logi, '%51');
  share(foreign, logi, '%49');
  share(energy, wind, '%100');
  share(energy, solar, '%60');
  share(logi, port, '%75');
  return arrange(b.doc(D('Şirket / grup yapısı')));
}

async function projectFinance() {
  const b = new Builder('proje-finansmani');
  const box = (x: number, y: number, text: string, color: Hue, tag?: string) => b.shape('company', x, y, text, { w: 208, tag, style: { color } });
  b.text(0, -72, 'Proje finansmanı yapısı', { fontSize: 24, fontWeight: 700, align: 'left' }, 640);
  const spv = box(460, 280, 'Proje Şirketi A.Ş.', 'teal', 'SPV');
  const sp1 = box(300, 0, 'Sponsor A', 'navy');
  const sp2 = box(620, 0, 'Sponsor B', 'navy');
  const lenders = box(0, 280, 'Kredi verenler (banka konsorsiyumu)', 'blue');
  const agent = box(0, 520, 'Teminat temsilcisi', 'gray');
  const epc = box(920, 120, 'EPC yüklenicisi', 'orange');
  const gov = box(920, 280, 'Kamu otoritesi', 'gray');
  const om = box(920, 440, 'O&M operatörü', 'orange');
  const offtaker = box(460, 600, 'Alıcı (enerji alım sözleşmesi)', 'green');
  const at = (side: 'top' | 'right' | 'bottom' | 'left', t = 0.5) => ({ side, t });
  const both = { startCap: 'arrow' as const };
  const secured = { stroke: 'dashed' as const, color: 'red' as const };
  b.link(sp1, spv, { role: 'ownership', text: '%60', start: at('bottom'), end: at('top', 0.3) });
  b.link(sp2, spv, { role: 'ownership', text: '%40', start: at('bottom'), end: at('top', 0.7) });
  b.link(lenders, spv, { ...both, text: 'Kredi / geri ödeme', start: at('right'), end: at('left') });
  b.link(spv, agent, { text: 'Teminat paketi', style: secured, start: at('bottom', 0.15), end: at('right') });
  b.link(agent, lenders, { text: 'Rehinler', style: secured, start: at('top'), end: at('bottom') });
  b.link(spv, epc, { text: 'EPC sözleşmesi', start: at('right', 0.2), end: at('left') });
  b.link(gov, spv, { text: 'Lisans ve izinler', start: at('left'), end: at('right') });
  b.link(spv, om, { text: 'O&M sözleşmesi', start: at('right', 0.8), end: at('left') });
  b.link(spv, offtaker, { ...both, text: 'Enerji / satış bedeli', start: at('bottom', 0.6), end: at('top', 0.6) });
  return b.doc(D('Proje finansmanı yapısı'));
}

async function disputeFlow() {
  const b = new Builder('dava-sureci');
  const start = b.shape('pill', 0, 0, 'Uyuşmazlık doğar');
  const mandatory = b.shape('diamond', 0, 0, 'Arabuluculuk dava şartı mı?', { w: 208, ...hue('orange') });
  const med = b.shape('rect', 0, 0, 'Arabuluculuk görüşmeleri');
  const agreed = b.shape('diamond', 0, 0, 'Anlaşma sağlandı mı?', hue('orange'));
  const settle = b.shape('document', 0, 0, 'Anlaşma belgesi', hue('green'));
  const suit = b.shape('rect', 0, 0, 'Dava dilekçesi verilir', hue('purple'));
  const answer = b.shape('rect', 0, 0, 'Cevap ve ikinci dilekçeler');
  const prelim = b.shape('rect', 0, 0, 'Ön inceleme duruşması');
  const evidence = b.shape('rect', 0, 0, 'Tahkikat ve bilirkişi');
  const judgment = b.shape('rect', 0, 0, 'Karar', hue('navy'));
  const appeal = b.shape('diamond', 0, 0, 'İstinafa başvuruldu mu?', { w: 192, ...hue('orange') });
  const ended = b.shape('pill', 0, 0, 'Uyuşmazlık sona erer', hue('green'));
  const bam = b.shape('subprocess', 0, 0, 'Bölge adliye mahkemesi');
  const final = b.shape('pill', 0, 0, 'Karar kesinleşir', hue('green'));
  b.link(start, mandatory);
  b.link(mandatory, med, yes);
  b.link(mandatory, suit, no);
  b.link(med, agreed);
  b.link(agreed, settle, yes);
  b.link(agreed, suit, no);
  b.link(settle, ended);
  b.link(suit, answer);
  b.link(answer, prelim);
  b.link(prelim, evidence);
  b.link(evidence, judgment);
  b.link(judgment, appeal);
  b.link(appeal, bam, yes);
  b.link(appeal, final, no);
  b.link(bam, final);
  return arrange(b.doc(D('Dava / uyuşmazlık süreç akışı')));
}

// ---------------------------------------------------------------- Wireframes

function phone(b: Builder, x: number, y: number, time = '9:41'): ShapeElement {
  return b.shape('wfPhone', x, y, time);
}

async function loginScreen() {
  const b = new Builder('giris-ekrani');
  const ph = phone(b, 0, 0);
  const cx = (w: number) => Math.round(ph.x + (ph.w - w) / 2);
  const kids = [
    b.wf('avatar', cx(64), 96, { text: '', w: 64, h: 64 }),
    b.wf('heading', cx(280), 180, { text: 'Tekrar hoş geldiniz', w: 280, style: { align: 'center' } }),
    b.wf('paragraph', cx(280), 218, { text: 'Devam etmek için hesabınıza giriş yapın.', w: 280, style: { align: 'center' } }),
    b.wf('input', cx(280), 268),
    b.wf('input', cx(280), 320, { text: 'Şifre' }),
    b.wf('checkbox', 40, 376),
    b.wf('button', cx(280), 420, { text: 'Giriş yap', w: 280 }),
    b.wf('button', cx(160), 472, { variant: 'link', text: 'Şifremi unuttum', w: 160 }),
    b.wf('paragraph', cx(280), 650, { text: 'Hesabınız yok mu? Kaydolun', w: 280, style: { align: 'center', fontSize: 13 } }),
  ];
  b.inside(ph, ...kids);
  return b.doc(W('Giriş ekranı'));
}

async function dashboard() {
  const b = new Builder('dashboard');
  const br = b.shape('wfBrowser', 0, 0, 'https://panel.ornek.com');
  const kids = [
    b.wf('navbar', 0, 40, { w: 1024, text: 'Ofis Paneli\nGenel bakış\nDosyalar\nMüvekkiller\nRaporlar', value: 0 }),
    b.wf('sidebar', 0, 96, { h: 576, text: 'Panel\nDosyalar\nDuruşmalar\nFaturalar\nAyarlar' }),
    b.wf('heading', 256, 120, { text: 'Genel bakış', w: 360 }),
    b.wf('badge', 936, 124, { text: 'Canlı' }),
    b.wf('tabs', 256, 168, { w: 752, text: 'Bu hafta\nBu ay\nYıl başından beri' }),
    b.wf('card', 256, 224, { w: 240, h: 160, text: 'Açık dosyalar\n128 dosya · 12 yeni' }),
    b.wf('card', 512, 224, { w: 240, h: 160, text: 'Yaklaşan duruşmalar\n9 duruşma · 3 bu hafta' }),
    b.wf('card', 768, 224, { w: 240, h: 160, text: 'Tahsil edilecek\n₺ 412.500 · 18 fatura' }),
    b.wf('progress', 256, 404, { w: 752, value: 64 }),
  ];
  const table = b.shape('table', 256, 436, '', {
    w: 752,
    style: { color: 'gray' },
    cells: [
      ['Dosya', 'Müvekkil', 'Durum', 'Sonraki işlem'],
      [sample.caseNo(0, 112), 'Anadolu Enerji A.Ş.', 'Tahkikat', sample.tr(5)],
      [sample.caseNo(0, 87), 'Nordic Partners GmbH', 'Arabuluculuk', sample.tr(8)],
      [sample.caseNo(1, 451), 'Liman İşletme Ltd.', 'İstinaf', sample.tr(-45)],
    ],
  });
  b.inside(br, ...kids, table);
  return b.doc(W('Dashboard'));
}

async function onboarding() {
  const b = new Builder('mobil-onboarding');
  const screens: [string, string, string][] = [
    ['Dosyalarınız tek yerde', 'Tüm sözleşme ve yazışmalara her yerden ulaşın.', 'Devam'],
    ['Süreleri kaçırmayın', 'Duruşma ve kesin süreler için zamanında hatırlatma alın.', 'Devam'],
    ['Bildirimlere izin verin', 'Önemli gelişmelerden anında haberdar olun.', 'Başlayalım'],
  ];
  screens.forEach(([title, text, cta], i) => {
    const ph = phone(b, i * 400, 0);
    const cx = (w: number) => Math.round(ph.x + (ph.w - w) / 2);
    const kids = [
      b.wf('button', ph.x + ph.w - 96, 48, { variant: 'link', text: 'Atla', w: 72 }),
      b.wf('image', cx(280), 112, { w: 280, h: 240 }),
      b.wf('heading', cx(280), 384, { text: title, w: 280, style: { align: 'center' } }),
      b.wf('paragraph', cx(280), 424, { text, w: 280, style: { align: 'center' } }),
      ...[0, 1, 2].map((k) => b.shape('ellipse', cx(52) + k * 20, 520, '', { w: 12, h: 12, style: { color: k === i ? 'blue' : 'gray', fill: k === i ? 'solid' : 'tint' } })),
      b.wf('button', cx(280), 600, { text: cta, w: 280 }),
    ];
    if (i === 2) kids.push(b.wf('toggle', cx(240), 476, { text: 'Bildirimler açık', w: 240 }));
    b.inside(ph, ...kids);
  });
  return b.doc(W('Mobil onboarding'));
}

// ---------------------------------------------------------------- Cards

async function kanban() {
  const b = new Builder('kanban');
  const cols: [string, Hue][] = [['Yapılacak', 'gray'], ['Devam ediyor', 'blue'], ['İncelemede', 'orange'], ['Tamamlandı', 'green']];
  const [todoC, doing, review, done] = cols.map(([t, c], i) => b.shape('column', i * 320, 0, t, { style: { color: c } }));
  b.card(todoC!, 'Müvekkil görüşmesini planla', { labels: [{ text: 'Müvekkil', color: 'blue' }], due: sample.iso(6) });
  b.card(todoC!, 'Vekâletnameyi güncelle', { assignee: 'Deniz Şahin' });
  b.card(todoC!, 'Bilirkişi raporuna itiraz', { labels: [{ text: 'Acil', color: 'red' }], due: sample.iso(2), stripe: true, style: { color: 'red' } });
  b.card(doing!, 'Kira sözleşmesi revizyonu', {
    labels: [{ text: 'Sözleşme', color: 'purple' }],
    assignee: 'Can Öztürk',
    body: todo([['Kira artış maddesi', true], ['Teminat bedeli', false], ['Tahliye taahhüdü', false]]),
  });
  b.card(doing!, 'KVKK aydınlatma metni', { body: [para('Web sitesi ve mobil uygulama için ayrı metin hazırlanacak.')], assignee: 'Ayşe Yılmaz' });
  b.card(review!, 'Hisse devir sözleşmesi', { labels: [{ text: 'Şirketler', color: 'teal' }], due: sample.iso(9), assignee: 'Murat Demir' });
  b.card(done!, 'Ticaret sicil tescili', { body: todo([['Genel kurul kararı', true], ['Sicil başvurusu', true]]) });
  b.card(done!, 'Ön inceleme duruşması', { labels: [{ text: 'Dava', color: 'orange' }] });
  return b.doc(K('Kanban panosu'));
}

async function meetingNotes() {
  const b = new Builder('toplanti-notu');
  b.card(null, `Haftalık ekip toplantısı · ${sample.tr(-2)}`, {
    x: 0,
    y: 0,
    w: 360,
    stripe: true,
    style: { color: 'purple' },
    labels: [{ text: 'Toplantı notu', color: 'purple' }],
    body: [
      { type: 'p', content: [{ text: 'Katılımcılar: ', marks: ['b'] }, { text: 'Ayşe, Can, Deniz, Murat' }] },
      { type: 'p', content: [{ text: 'Gündem', marks: ['b'] }] },
      bullets(['Açık dosyaların durumu', 'Yeni müvekkil başvuruları', 'Bu ayın faturalandırması']),
      { type: 'p', content: [{ text: 'Kararlar', marks: ['b'] }] },
      { type: 'ol', items: [[{ text: 'Duruşma takvimi her pazartesi güncellenecek.' }], [{ text: 'Faturalar ayın 25’inde kesilecek.' }]] },
    ],
  });
  const cols: [string, Hue][] = [['Aksiyonlar', 'blue'], ['Takipte', 'orange'], ['Tamamlandı', 'green']];
  const [a, f, d] = cols.map(([t, c], i) => b.shape('column', 420 + i * 320, 0, t, { style: { color: c } }));
  b.card(a!, 'Duruşma takvimini paylaş', { assignee: 'Deniz Şahin', due: sample.iso(3) });
  b.card(a!, 'Yeni müvekkil sözleşmeleri', { assignee: 'Can Öztürk', body: todo([['Ücret sözleşmesi', false], ['Vekâletname', false]]) });
  b.card(f!, 'Aylık faturalar', { assignee: 'Murat Demir', due: sample.iso(11), labels: [{ text: 'Finans', color: 'green' }] });
  b.card(d!, 'Dosya durum raporu', { assignee: 'Ayşe Yılmaz' });
  return b.doc(K('Toplantı notu ve aksiyon panosu'));
}

export const TEMPLATE_DEFS: TemplateDef[] = [
  { id: 'basit-akis', build: simpleFlow },
  { id: 'surec-akisi', build: processFlow },
  { id: 'sekil-rehberi', build: shapeGuide },
  { id: 'swimlane', build: swimlane },
  { id: 'mind-map', build: mindMap },
  { id: 'organizasyon', build: orgChart },
  { id: 'sequence', build: sequence },
  { id: 'kullanici-akisi', build: userFlow },
  { id: 'grup-yapisi', build: groupStructure },
  { id: 'proje-finansmani', build: projectFinance },
  { id: 'dava-sureci', build: disputeFlow },
  { id: 'giris-ekrani', build: loginScreen },
  { id: 'dashboard', build: dashboard },
  { id: 'mobil-onboarding', build: onboarding },
  { id: 'kanban', build: kanban },
  { id: 'toplanti-notu', build: meetingNotes },
];
