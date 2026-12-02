/** Turkish strings (default). Every user-visible string lives in the i18n files. */
export const tr = {
  'app.name': 'Taslak',
  'app.untitled': 'Adsız',
  'mode.diagram': 'Diyagram',
  'mode.wireframe': 'Wireframe',
  'mode.card': 'Kart',
  'mode.label': 'Mod',
  'theme.toggle': 'Temayı değiştir',
  'theme.light': 'Açık tema',
  'theme.dark': 'Koyu tema',
  'zoom.in': 'Yakınlaştır',
  'zoom.out': 'Uzaklaştır',
  'zoom.fit': 'Tümünü sığdır',
  'tabs.new': 'Yeni sekme',
  'tabs.close': 'Sekmeyi kapat',
  'modules.launchFailed': '"{name}" başlatılamadı: {error}',
  'file.openFailed': 'Dosya açılamadı: {error}',
  'file.invalid': 'Geçersiz .taslak dosyası: {name}',
} as const;

export type MessageKey = keyof typeof tr;
