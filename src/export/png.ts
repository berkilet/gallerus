/** Small PNG helpers: pixel density (pHYs) so pasted/opened images keep their on-screen size. */

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Pixels per metre for a DPI value (PNG stores density per metre). */
export const dpiToPpm = (dpi: number) => Math.round(dpi / 0.0254);

/** DPI that makes an image rendered at `scale` print/paste at the size it had on screen (96 DPI at 1x). */
export const dpiForScale = (scale: number) => Math.round(96 * scale);

interface Chunk {
  type: string;
  start: number; // offset of the length field
  end: number; // offset after the CRC
}

function chunks(png: Uint8Array): Chunk[] {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const out: Chunk[] = [];
  let p = 8;
  while (p + 12 <= png.length) {
    const len = v.getUint32(p);
    const type = String.fromCharCode(png[p + 4]!, png[p + 5]!, png[p + 6]!, png[p + 7]!);
    out.push({ type, start: p, end: p + 12 + len });
    p += 12 + len;
    if (type === 'IEND') break;
  }
  return out;
}

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length > 8 && SIGNATURE.every((b, i) => bytes[i] === b);
}

/** Returns a copy of `png` whose pHYs chunk says `dpi` (replacing any existing one; placed right after IHDR). */
export function withPhys(png: Uint8Array, dpi: number): Uint8Array {
  if (!isPng(png)) throw new Error('Not a PNG');
  const list = chunks(png);
  const ihdr = list[0];
  if (!ihdr || ihdr.type !== 'IHDR') throw new Error('PNG without IHDR');
  const phys = new Uint8Array(21);
  const v = new DataView(phys.buffer);
  v.setUint32(0, 9);
  phys.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  const ppm = dpiToPpm(dpi);
  v.setUint32(8, ppm);
  v.setUint32(12, ppm);
  phys[16] = 1; // unit: metre
  v.setUint32(17, crc32(phys.subarray(4, 17)));
  const rest = list.slice(1).filter((c) => c.type !== 'pHYs');
  const size = ihdr.end + phys.length + rest.reduce((n, c) => n + c.end - c.start, 0);
  const out = new Uint8Array(size);
  out.set(png.subarray(0, ihdr.end), 0);
  out.set(phys, ihdr.end);
  let p = ihdr.end + phys.length;
  for (const c of rest) {
    out.set(png.subarray(c.start, c.end), p);
    p += c.end - c.start;
  }
  return out;
}

/** Reads the pHYs density back as DPI (x axis), or null when absent / not in metres. */
export function readPhysDpi(png: Uint8Array): number | null {
  const c = chunks(png).find((x) => x.type === 'pHYs');
  if (!c) return null;
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  if (png[c.start + 16] !== 1) return null;
  return Math.round(v.getUint32(c.start + 8) * 0.0254);
}

export { crc32 as _crc32 };
