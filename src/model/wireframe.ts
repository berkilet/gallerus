/** Wireframe component catalogue: default size, text and options for each component (SPEC 4.2). */
import { formatTr, today } from './dates';
import { createShape } from './defaults';
import type { ShapeElement, WfComponent } from './types';

interface WfDefaults {
  w: number;
  h: number;
  /** A function for text computed when the component is created (today's date). */
  text: string | (() => string);
  patch?: Partial<ShapeElement>;
  /** Height follows the text (paragraph, list, heading). */
  grow?: boolean;
}

export const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';

export const WF_DEFAULTS: Record<WfComponent, WfDefaults> = {
  navbar: { w: 960, h: 56, text: 'Marka\nAna sayfa\nÜrünler\nHakkında\nİletişim', patch: { value: 1 } },
  sidebar: { w: 224, h: 480, text: 'Panel\nRaporlar\nMüşteriler\nFaturalar\nAyarlar', patch: { value: 0 } },
  tabs: { w: 400, h: 40, text: 'Genel\nAyrıntılar\nGeçmiş', patch: { value: 0 } },
  breadcrumb: { w: 320, h: 24, text: 'Ana sayfa\nProjeler\nRapor' },
  pagination: { w: 296, h: 32, text: '1\n2\n3\n4\n5', patch: { value: 1 } },
  menu: { w: 192, h: 168, text: 'Düzenle\nKopyala\nPaylaş\nSil', patch: { value: 0 } },
  button: { w: 136, h: 40, text: 'Gönder', patch: { variant: 'primary' } },
  input: { w: 280, h: 40, text: 'E-posta adresi' },
  textarea: { w: 280, h: 112, text: 'Mesajınız…' },
  search: { w: 280, h: 40, text: 'Ara…' },
  checkbox: { w: 200, h: 24, text: 'Beni hatırla', patch: { state: 'selected' } },
  radio: { w: 200, h: 24, text: 'Seçenek A', patch: { state: 'selected' } },
  toggle: { w: 200, h: 24, text: 'Bildirimler', patch: { state: 'selected' } },
  dropdown: { w: 240, h: 40, text: 'Seçiniz' },
  slider: { w: 240, h: 24, text: '', patch: { value: 40 } },
  datepicker: { w: 200, h: 40, text: () => formatTr(today()) },
  heading: { w: 320, h: 34, text: 'Başlık', grow: true },
  paragraph: { w: 320, h: 80, text: LOREM, grow: true },
  list: { w: 240, h: 96, text: 'Birinci madde\nİkinci madde\nÜçüncü madde', grow: true },
  card: { w: 240, h: 232, text: 'Kart başlığı\nKısa açıklama metni burada yer alır.' },
  avatar: { w: 48, h: 48, text: 'Ayşe Yılmaz' },
  image: { w: 240, h: 160, text: '' },
  icon: { w: 24, h: 24, text: 'star' },
  badge: { w: 72, h: 24, text: 'Yeni' },
  modal: { w: 400, h: 224, text: 'Onay\nBu işlemi gerçekleştirmek istediğinize emin misiniz?' },
  alert: { w: 360, h: 56, text: 'Değişiklikler kaydedildi.' },
  progress: { w: 240, h: 16, text: '', patch: { value: 60 } },
  tooltip: { w: 160, h: 44, text: 'İpucu metni' },
};

export function createWf(component: WfComponent, cx: number, cy: number, patch: Partial<ShapeElement> = {}): ShapeElement {
  const d = WF_DEFAULTS[component];
  return createShape('wf', cx, cy, {
    w: d.w,
    h: d.h,
    text: typeof d.text === 'function' ? d.text() : d.text,
    component,
    state: 'normal',
    autoGrow: !!d.grow,
    ...d.patch,
    ...patch,
    style: {
      color: 'blue',
      fill: 'tint',
      stroke: 'solid',
      strokeWidth: 1.5,
      font: 'inter',
      fontSize: component === 'heading' ? 24 : 14,
      fontWeight: component === 'heading' ? 700 : 400,
      align: 'left',
      valign: 'middle',
      textColor: null,
      ...patch.style,
    },
  });
}

export function isWf(el: { type: string; shape?: string } | undefined): el is ShapeElement {
  return !!el && el.type === 'shape' && el.shape === 'wf';
}

/** Lines of a multi-item component. */
export function items(text: string): string[] {
  return text.split('\n').filter((l, i, a) => l !== '' || i < a.length - 1);
}

export const WF_ICONS = ['star', 'home', 'user', 'search', 'settings', 'bell', 'mail', 'heart', 'menu', 'plus', 'check', 'close', 'calendar', 'chevron'] as const;
export type WfIcon = (typeof WF_ICONS)[number];
