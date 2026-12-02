/** The Phase 1 acceptance drawing: 10 shapes around "Şirket İşleyişi – Onay Süreci". Also used by tests. */
import { createShape, createText } from '../model/defaults';
import { createDocument } from '../model/document';
import type { Element, ShapeElement, TaslakDocument } from '../model/types';

let seq = 0;
const fixedId = () => `s${++seq}`;

export function acceptanceDocument(): TaslakDocument {
  seq = 0;
  const doc = createDocument();
  doc.id = 'acceptance';
  const shapes: Element[] = [
    createText(400, 40, { text: 'Şirket İşleyişi – Onay Süreci', w: 480, h: 34, style: { fontSize: 24, fontWeight: 700, color: 'gray' } as never }),
    createShape('roundRect', 120, 140, { text: 'Talep oluşturulur' }),
    createShape('rect', 320, 140, { text: 'Birim yöneticisi inceler', style: { color: 'navy' } as never }),
    createShape('diamond', 530, 140, { text: 'Uygun mu?', style: { color: 'orange' } as never }),
    createShape('rect', 740, 140, { text: 'Hukuk görüşü (İç Denetim)', style: { color: 'purple', fill: 'solid' } as never }),
    createShape('ellipse', 120, 300, { text: 'Bütçe onayı', style: { color: 'green' } as never }),
    createShape('hexagon', 320, 300, { text: 'Sözleşme hazırlığı', style: { color: 'teal', fill: 'outline' } as never }),
    createShape('sticky', 540, 320, { text: 'Not: Ödeme şartları çğıİöşü ÇĞIÖŞÜ kontrol edilecek.' }),
    createShape('cloud', 760, 300, { text: 'Dış danışman', style: { color: 'gray', font: 'hand', fontSize: 18 } as never }),
    createShape('star', 120, 460, { text: 'Onaylandı', style: { color: 'yellow', fontWeight: 700 } as never, rotation: 8 }),
  ];
  shapes.forEach((s, i) => {
    s.id = fixedId();
    s.z = i + 1;
    if (s.type === 'shape') (s as ShapeElement).style = { ...s.style };
    doc.elements[s.id] = s;
  });
  return doc;
}
