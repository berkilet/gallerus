/**
 * Diagram element library (SPEC 4.1). Each item creates fresh elements centred on a point. Connector items create
 * free arrows that the user attaches by dragging their ends.
 */
import type { MessageKey } from '../i18n';
import { createConnector, createShape, createText, freeEnd } from '../model/defaults';
import type { Point } from '../model/geometry';
import type { ConnectorElement, Element, ElementStyle, ShapeElement, ShapeKind, WfComponent, ChartKind } from '../model/types';
import { createWf } from '../model/wireframe';
import { defaultChart } from '../model/chart';
import type { RichDoc } from '../model/rich';
import { fitTextHeight } from '../store/commands';

export type CategoryId = 'general' | 'flowchart' | 'swimlane' | 'org' | 'mindmap' | 'sequence' | 'charts' | 'wfFrames' | 'wfNav' | 'wfForm' | 'wfContent' | 'wfFeedback' | 'cards' | 'board';
/** Library mode a category belongs to (the mode switcher picks the visible set). */
export type LibraryMode = 'diagram' | 'wireframe' | 'card';
export const CATEGORIES: { id: CategoryId; label: MessageKey; mode: LibraryMode }[] = [
  { id: 'flowchart', label: 'lib.cat.flowchart', mode: 'diagram' },
  { id: 'general', label: 'lib.cat.general', mode: 'diagram' },
  { id: 'swimlane', label: 'lib.cat.swimlane', mode: 'diagram' },
  { id: 'org', label: 'lib.cat.org', mode: 'diagram' },
  { id: 'mindmap', label: 'lib.cat.mindmap', mode: 'diagram' },
  { id: 'sequence', label: 'lib.cat.sequence', mode: 'diagram' },
  { id: 'charts', label: 'lib.cat.charts', mode: 'diagram' },
  { id: 'wfFrames', label: 'lib.cat.wfFrames', mode: 'wireframe' },
  { id: 'wfNav', label: 'lib.cat.wfNav', mode: 'wireframe' },
  { id: 'wfForm', label: 'lib.cat.wfForm', mode: 'wireframe' },
  { id: 'wfContent', label: 'lib.cat.wfContent', mode: 'wireframe' },
  { id: 'wfFeedback', label: 'lib.cat.wfFeedback', mode: 'wireframe' },
  { id: 'cards', label: 'lib.cat.cards', mode: 'card' },
  { id: 'board', label: 'lib.cat.board', mode: 'card' },
];

export interface LibraryItem {
  id: string;
  category: CategoryId;
  label: MessageKey;
  /** Extra search words (Turkish and English). */
  keywords: string;
  create(at: Point): Element[];
}

const shape = (kind: ShapeKind, patch: Partial<ShapeElement> = {}) => (at: Point) => [createShape(kind, at.x, at.y, patch)];
const sized = (kind: ShapeKind, w: number, h: number, patch: Partial<ShapeElement> = {}) => (at: Point) => [createShape(kind, at.x, at.y, { w, h, ...patch })];
const st = (s: Partial<ElementStyle>) => s as ElementStyle;
const chart = (kind: ChartKind) => (at: Point) => [createShape('chart', at.x, at.y, { chart: defaultChart(kind), ...(kind === 'pie' || kind === 'donut' ? { w: 320 } : {}) })];

function arrow(dx: number, dy: number, patch: Partial<ConnectorElement>) {
  return (at: Point) => [createConnector(freeEnd(at.x - dx / 2, at.y - dy / 2), freeEnd(at.x + dx / 2, at.y + dy / 2), patch)];
}

export const LIBRARY: LibraryItem[] = [
  // Charts (SPEC 4.1: column, bar, line, area, pie, donut)
  { id: 'ch-column', category: 'charts', label: 'chart.column', keywords: 'grafik chart sütun column bar dikey', create: chart('column') },
  { id: 'ch-bar', category: 'charts', label: 'chart.bar', keywords: 'grafik chart çubuk bar yatay horizontal', create: chart('bar') },
  { id: 'ch-line', category: 'charts', label: 'chart.line', keywords: 'grafik chart çizgi line trend', create: chart('line') },
  { id: 'ch-area', category: 'charts', label: 'chart.area', keywords: 'grafik chart alan area', create: chart('area') },
  { id: 'ch-pie', category: 'charts', label: 'chart.pie', keywords: 'grafik chart pasta pie dilim pay oran', create: chart('pie') },
  { id: 'ch-donut', category: 'charts', label: 'chart.donut', keywords: 'grafik chart halka donut simit', create: chart('donut') },
  // Flowchart
  { id: 'fc-terminator', category: 'flowchart', label: 'lib.terminator', keywords: 'başla bitir start end terminal kapsül', create: shape('pill', { text: 'Başla' }) },
  { id: 'fc-process', category: 'flowchart', label: 'lib.process', keywords: 'süreç işlem process adım step kutu', create: shape('rect', { text: 'Süreç' }) },
  { id: 'fc-decision', category: 'flowchart', label: 'lib.decision', keywords: 'karar decision baklava koşul evet hayır', create: shape('diamond', { text: 'Karar?', style: st({ color: 'orange' }) }) },
  { id: 'fc-io', category: 'flowchart', label: 'lib.io', keywords: 'girdi çıktı input output veri paralelkenar', create: shape('parallelogram', { text: 'Girdi / Çıktı', style: st({ color: 'purple' }) }) },
  { id: 'fc-document', category: 'flowchart', label: 'lib.document', keywords: 'belge document evrak', create: shape('document', { text: 'Belge', style: st({ color: 'gray' }) }) },
  { id: 'fc-documents', category: 'flowchart', label: 'lib.documents', keywords: 'çoklu belge documents evraklar', create: shape('documents', { text: 'Belgeler', style: st({ color: 'gray' }) }) },
  { id: 'fc-database', category: 'flowchart', label: 'lib.database', keywords: 'veritabanı database silindir db kayıt', create: shape('cylinder', { text: 'Veritabanı' }) },
  { id: 'fc-subprocess', category: 'flowchart', label: 'lib.subprocess', keywords: 'alt süreç subprocess predefined', create: shape('subprocess', { text: 'Alt süreç' }) },
  { id: 'fc-delay', category: 'flowchart', label: 'lib.delay', keywords: 'gecikme bekleme delay wait', create: shape('delay', { text: 'Bekleme', style: st({ color: 'yellow' }) }) },
  { id: 'fc-manual', category: 'flowchart', label: 'lib.manual', keywords: 'manuel işlem manual operation elle', create: shape('manualOp', { text: 'Manuel işlem', style: st({ color: 'teal' }) }) },
  { id: 'fc-preparation', category: 'flowchart', label: 'lib.preparation', keywords: 'hazırlık preparation altıgen', create: shape('hexagon', { text: 'Hazırlık', style: st({ color: 'navy' }) }) },
  { id: 'fc-connector', category: 'flowchart', label: 'lib.pageConnector', keywords: 'sayfa bağlayıcı connector daire bağlantı', create: sized('ellipse', 48, 48, { text: 'A', style: st({ fontWeight: 700 }) }) },
  { id: 'fc-arrow', category: 'flowchart', label: 'lib.arrow', keywords: 'ok bağlayıcı arrow çizgi', create: arrow(0, 96, {}) },

  // General
  { id: 'g-rect', category: 'general', label: 'shape.rect', keywords: 'kutu box rectangle', create: shape('rect') },
  { id: 'g-round', category: 'general', label: 'shape.roundRect', keywords: 'yuvarlak kutu rounded', create: shape('roundRect') },
  { id: 'g-ellipse', category: 'general', label: 'shape.ellipse', keywords: 'elips daire circle oval', create: shape('ellipse') },
  { id: 'g-triangle', category: 'general', label: 'shape.triangle', keywords: 'üçgen triangle', create: shape('triangle') },
  { id: 'g-hexagon', category: 'general', label: 'shape.hexagon', keywords: 'altıgen hexagon', create: shape('hexagon') },
  { id: 'g-star', category: 'general', label: 'shape.star', keywords: 'yıldız star', create: shape('star') },
  { id: 'g-cloud', category: 'general', label: 'shape.cloud', keywords: 'bulut cloud', create: shape('cloud') },
  { id: 'g-speech', category: 'general', label: 'shape.speech', keywords: 'konuşma balonu speech bubble', create: shape('speech') },
  { id: 'g-sticky', category: 'general', label: 'shape.sticky', keywords: 'yapışkan not sticky post-it', create: shape('sticky') },
  { id: 'g-text', category: 'general', label: 'tool.text', keywords: 'metin yazı text başlık', create: (at) => [createText(at.x, at.y, { text: 'Metin' })] },
  { id: 'g-badge', category: 'general', label: 'lib.badge', keywords: 'rozet etiket badge tag', create: sized('pill', 88, 28, { text: 'Etiket', style: st({ color: 'blue', fill: 'solid', fontSize: 12, fontWeight: 500 }) }) },
  { id: 'g-table', category: 'general', label: 'lib.table', keywords: 'tablo table grid', create: shape('table') },
  { id: 'g-group', category: 'general', label: 'lib.groupBox', keywords: 'grup kutusu group container', create: shape('groupBox', { text: 'Grup' }) },
  { id: 'g-frame', category: 'general', label: 'lib.frame', keywords: 'frame çerçeve sayfa artboard', create: shape('frame', { text: 'Frame' }) },

  // Swimlane
  { id: 'sl-horizontal', category: 'swimlane', label: 'lib.poolH', keywords: 'swimlane yatay havuz kulvar lane pool', create: shape('pool', { text: 'Süreç', orientation: 'horizontal' }) },
  { id: 'sl-vertical', category: 'swimlane', label: 'lib.poolV', keywords: 'swimlane dikey havuz kulvar lane pool', create: sized('pool', 560, 640, { text: 'Süreç', orientation: 'vertical' }) },

  // Organisation / company structure
  { id: 'org-person', category: 'org', label: 'lib.person', keywords: 'kişi kartı person çalışan yönetici avatar', create: shape('person', { text: 'Ad Soyad\nUnvan\nBirim' }) },
  { id: 'org-company', category: 'org', label: 'lib.company', keywords: 'şirket company holding a.ş. ltd', create: shape('company', { text: 'Şirket A.Ş.' }) },
  { id: 'org-spv', category: 'org', label: 'lib.spv', keywords: 'spv özel amaçlı şirket proje şirketi', create: shape('company', { text: 'Proje Şirketi', tag: 'SPV', style: st({ color: 'teal' }) }) },
  {
    id: 'org-share',
    category: 'org',
    label: 'lib.share',
    keywords: 'pay oranı ortaklık hisse ownership yüzde %',
    create: arrow(0, 96, { role: 'ownership', text: '%100', routing: 'orthogonal', endCap: 'triangle', labelT: 0.5 }),
  },

  // Mind map
  { id: 'mm-root', category: 'mindmap', label: 'lib.mindRoot', keywords: 'mind map zihin haritası merkez ana fikir', create: shape('mindRoot', { text: 'Ana fikir' }) },
  { id: 'mm-node', category: 'mindmap', label: 'lib.mindNode', keywords: 'mind map dal düğüm fikir', create: shape('mind', { text: 'Dal' }) },

  // Sequence
  { id: 'sq-participant', category: 'sequence', label: 'lib.participant', keywords: 'katılımcı participant sistem nesne yaşam çizgisi lifeline', create: shape('participant', { text: 'Sistem' }) },
  { id: 'sq-actor', category: 'sequence', label: 'lib.actor', keywords: 'aktör actor kullanıcı', create: shape('actor', { text: 'Kullanıcı' }) },
  { id: 'sq-sync', category: 'sequence', label: 'lib.msgSync', keywords: 'senkron mesaj sync çağrı', create: arrow(160, 0, { routing: 'straight', endCap: 'triangle', text: 'istek()' }) },
  { id: 'sq-async', category: 'sequence', label: 'lib.msgAsync', keywords: 'asenkron mesaj async', create: arrow(160, 0, { routing: 'straight', endCap: 'arrow', text: 'bildirim' }) },
  { id: 'sq-return', category: 'sequence', label: 'lib.msgReturn', keywords: 'dönüş mesajı return yanıt', create: arrow(160, 0, { routing: 'straight', endCap: 'arrow', text: 'yanıt', style: { stroke: 'dashed' } as ElementStyle }) },
  { id: 'sq-activation', category: 'sequence', label: 'lib.activation', keywords: 'aktivasyon kutusu activation', create: shape('activation') },
  { id: 'sq-note', category: 'sequence', label: 'lib.note', keywords: 'not note açıklama', create: shape('note', { text: 'Not' }) },
  { id: 'sq-loop', category: 'sequence', label: 'lib.loop', keywords: 'loop döngü tekrar fragment', create: shape('fragment', { operator: 'loop', text: '[her kayıt için]' }) },
  { id: 'sq-alt', category: 'sequence', label: 'lib.alt', keywords: 'alt alternatif koşul fragment', create: shape('fragment', { operator: 'alt', text: '[onaylandı]' }) },

  // Wireframe (SPEC 4.2)
  { id: 'wf-browser', category: 'wfFrames', label: 'wf.browser', keywords: 'tarayıcı browser masaüstü web pencere desktop', create: shape('wfBrowser') },
  { id: 'wf-phone', category: 'wfFrames', label: 'wf.phone', keywords: 'telefon mobil phone mobile iphone android', create: shape('wfPhone') },
  { id: 'wf-tablet', category: 'wfFrames', label: 'wf.tablet', keywords: 'tablet ipad', create: shape('wfTablet') },
  wf('wfNav', 'navbar', 'wf.navbar', 'navbar üst menü header gezinme'),
  wf('wfNav', 'sidebar', 'wf.sidebar', 'sidebar yan menü kenar çubuğu'),
  wf('wfNav', 'tabs', 'wf.tabs', 'sekmeler tabs'),
  wf('wfNav', 'breadcrumb', 'wf.breadcrumb', 'breadcrumb ekmek kırıntısı yol'),
  wf('wfNav', 'pagination', 'wf.pagination', 'sayfalama pagination'),
  wf('wfNav', 'menu', 'wf.menu', 'menü açılır menu context'),
  wf('wfForm', 'button', 'wf.button', 'buton button düğme birincil primary'),
  wf('wfForm', 'button', 'wf.buttonSecondary', 'buton ikincil secondary', { variant: 'secondary', text: 'Vazgeç' }, 'wf-button-secondary'),
  wf('wfForm', 'button', 'wf.buttonLink', 'link buton bağlantı', { variant: 'link', text: 'Şifremi unuttum', w: 160 }, 'wf-button-link'),
  wf('wfForm', 'input', 'wf.input', 'metin girişi input alan text field'),
  wf('wfForm', 'textarea', 'wf.textarea', 'textarea çok satırlı'),
  wf('wfForm', 'search', 'wf.search', 'arama search'),
  wf('wfForm', 'checkbox', 'wf.checkbox', 'checkbox onay kutusu'),
  wf('wfForm', 'radio', 'wf.radio', 'radio seçenek'),
  wf('wfForm', 'toggle', 'wf.toggle', 'toggle anahtar switch'),
  wf('wfForm', 'dropdown', 'wf.dropdown', 'dropdown açılır liste select'),
  wf('wfForm', 'slider', 'wf.slider', 'slider kaydırıcı'),
  wf('wfForm', 'datepicker', 'wf.datepicker', 'tarih seçici date takvim'),
  wf('wfContent', 'heading', 'wf.heading', 'başlık heading'),
  wf('wfContent', 'paragraph', 'wf.paragraph', 'paragraf lorem metin'),
  wf('wfContent', 'list', 'wf.list', 'liste madde list'),
  { id: 'wf-table', category: 'wfContent', label: 'wf.table', keywords: 'tablo table grid', create: shape('table', { style: st({ color: 'gray' }), cells: [['Ad', 'Durum', 'Tarih'], ['Ayşe Yılmaz', 'Aktif', '12.03.2025'], ['Mehmet Kaya', 'Beklemede', '10.03.2025']] }) },
  wf('wfContent', 'card', 'wf.card', 'kart card'),
  wf('wfContent', 'avatar', 'wf.avatar', 'avatar profil kullanıcı'),
  wf('wfContent', 'image', 'wf.image', 'görsel resim image yer tutucu placeholder'),
  wf('wfContent', 'icon', 'wf.icon', 'ikon icon simge'),
  wf('wfContent', 'badge', 'wf.badge', 'rozet badge etiket'),
  wf('wfFeedback', 'modal', 'wf.modal', 'modal diyalog dialog pencere'),
  wf('wfFeedback', 'alert', 'wf.alert', 'toast uyarı alert bildirim'),
  wf('wfFeedback', 'progress', 'wf.progress', 'ilerleme progress yükleniyor'),
  wf('wfFeedback', 'tooltip', 'wf.tooltip', 'tooltip ipucu'),

  // Cards (SPEC 4.3)
  { id: 'card-plain', category: 'cards', label: 'card.plain', keywords: 'kart card görev task', create: card({ text: 'Yeni görev' }) },
  {
    id: 'card-checklist',
    category: 'cards',
    label: 'card.checklist',
    keywords: 'kart checklist yapılacaklar todo liste',
    create: card({ text: 'Hazırlık', body: todo([['Belgeleri topla', true], ['Taslağı gözden geçir', false], ['Onaya gönder', false]]) }),
  },
  {
    id: 'card-labels',
    category: 'cards',
    label: 'card.labeled',
    keywords: 'kart etiket label öncelik tarih kişi',
    create: card({ text: 'Müşteri görüşmesi', labels: [{ text: 'Öncelikli', color: 'red' }, { text: 'Satış', color: 'blue' }], due: '2025-03-14', assignee: 'Ayşe Yılmaz', stripe: true, style: { color: 'red' } as ShapeElement['style'] }),
  },
  { id: 'card-note', category: 'cards', label: 'shape.sticky', keywords: 'not yapışkan sticky', create: shape('sticky') },
  { id: 'board-column', category: 'board', label: 'card.column', keywords: 'sütun kolon column liste kanban', create: (at) => [createShape('column', at.x, at.y, { text: 'Sütun' })] },
  { id: 'board-kanban', category: 'board', label: 'card.board', keywords: 'kanban pano board 3 sütun', create: board },
];

function todo(items: [string, boolean][]): RichDoc {
  return [{ type: 'todo', items: items.map(([text, checked]) => ({ checked, content: [{ text }] })) }];
}

/** A card sized to its content. */
function card(patch: Partial<ShapeElement>) {
  return (at: Point) => {
    const c = createShape('card', at.x, at.y, patch);
    fitTextHeight(c);
    c.y = Math.round(at.y - c.h / 2);
    return [c];
  };
}

/** Three columns with a few cards (the cards are placed inside; the board normaliser stacks them). */
function board(at: Point): Element[] {
  const titles: [string, ShapeElement['style']['color']][] = [['Yapılacak', 'gray'], ['Devam ediyor', 'blue'], ['Tamamlandı', 'green']];
  const out: Element[] = [];
  titles.forEach(([title, color], i) => {
    const col = createShape('column', at.x - 336 + i * 320, at.y, { text: title, style: { color } as ShapeElement['style'] });
    col.y = Math.round(at.y - 200);
    out.push(col);
    const sample = [['Gereksinimleri topla'], ['Taslak sözleşme'], ['Onay toplantısı']][i]!;
    sample.forEach((t, k) => {
      const c = createShape('card', col.x + col.w / 2, col.y + 80 + k * 120, { text: t, parentId: col.id });
      fitTextHeight(c);
      out.push(c);
    });
  });
  return out;
}

function wf(category: CategoryId, component: WfComponent, label: MessageKey, keywords: string, patch: Partial<ShapeElement> = {}, id = `wf-${component}`): LibraryItem {
  return { id, category, label, keywords: `wireframe ${keywords}`, create: (at) => [createWf(component, at.x, at.y, patch)] };
}

export function categoryMode(id: CategoryId): LibraryMode {
  return CATEGORIES.find((c) => c.id === id)!.mode;
}

export function normalize(s: string): string {
  return s.toLocaleLowerCase('tr-TR').normalize('NFC');
}

/** Search in the translated label and the keywords (Turkish-aware lower-casing). */
export function searchLibrary(query: string, labelOf: (k: MessageKey) => string): LibraryItem[] {
  const q = normalize(query.trim());
  if (!q) return LIBRARY;
  const words = q.split(/\s+/);
  return LIBRARY.filter((it) => {
    const hay = normalize(`${labelOf(it.label)} ${it.keywords}`);
    return words.every((w) => hay.includes(w));
  });
}

/** Icons are not listed items: their id is `icon:<name>` (library icon grid, drag and drop). */
export const ICON_ITEM_PREFIX = 'icon:';

export function findLibraryItem(id: string): LibraryItem | undefined {
  if (id.startsWith(ICON_ITEM_PREFIX)) {
    const icon = id.slice(ICON_ITEM_PREFIX.length);
    return { id, category: 'general', label: 'lib.icon', keywords: '', create: (at) => [createShape('icon', at.x, at.y, { icon })] };
  }
  return LIBRARY.find((i) => i.id === id);
}
