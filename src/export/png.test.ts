import { describe, expect, it } from 'vitest';
import { _crc32, dpiForScale, dpiToPpm, isPng, readPhysDpi, withPhys } from './png';

/** A valid 1×1 RGBA PNG (generated once with a reference encoder). */
const ONE_PX = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);

function chunkTypes(png: Uint8Array): string[] {
  const v = new DataView(png.buffer, png.byteOffset);
  const out: string[] = [];
  for (let p = 8; p < png.length; ) {
    const len = v.getUint32(p);
    out.push(String.fromCharCode(...png.subarray(p + 4, p + 8)));
    p += 12 + len;
  }
  return out;
}

describe('png density (pHYs)', () => {
  it('computes crc32 like zlib', () => {
    expect(_crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
  });

  it('maps scale to DPI and DPI to pixels per metre', () => {
    expect(dpiForScale(1)).toBe(96);
    expect(dpiForScale(2)).toBe(192);
    expect(dpiToPpm(192)).toBe(7559);
  });

  it('inserts pHYs right after IHDR and keeps the image valid', () => {
    const out = withPhys(ONE_PX, 192);
    expect(isPng(out)).toBe(true);
    expect(chunkTypes(out)).toEqual(['IHDR', 'pHYs', 'IDAT', 'IEND']);
    expect(out.length).toBe(ONE_PX.length + 21);
    expect(readPhysDpi(out)).toBe(192);
    // The chunk CRC is correct.
    const v = new DataView(out.buffer);
    expect(v.getUint32(33 + 17)).toBe(_crc32(out.subarray(33 + 4, 33 + 17)));
  });

  it('replaces an existing pHYs instead of adding a second one', () => {
    const out = withPhys(withPhys(ONE_PX, 96), 288);
    expect(chunkTypes(out).filter((t) => t === 'pHYs')).toHaveLength(1);
    expect(readPhysDpi(out)).toBe(288);
  });

  it('rejects non-PNG data', () => {
    expect(() => withPhys(new Uint8Array([1, 2, 3]), 96)).toThrow();
    expect(readPhysDpi(ONE_PX)).toBeNull();
  });
});
