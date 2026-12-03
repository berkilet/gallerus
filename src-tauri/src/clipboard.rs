//! Image → system clipboard (Windows). The webview's async clipboard only hands Windows a bitmap
//! without pixel density, so Word/Outlook/PowerPoint would paste a 2x image at twice its size.
//! Here we put two formats on the clipboard ourselves: the registered "PNG" format (Office prefers
//! it and reads its pHYs density) and CF_DIBV5 with the same density, for every other app.

/// Decodes a PNG into tightly packed 8-bit RGBA.
pub fn decode_rgba(png_bytes: &[u8]) -> Result<(u32, u32, Vec<u8>), String> {
    let mut decoder = png::Decoder::new(png_bytes);
    decoder.set_transformations(png::Transformations::normalize_to_color8());
    let mut reader = decoder.read_info().map_err(|e| e.to_string())?;
    let mut buf = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut buf).map_err(|e| e.to_string())?;
    let (w, h) = (info.width, info.height);
    let px = (w * h) as usize;
    let src = &buf[..info.buffer_size()];
    let rgba = match info.color_type {
        png::ColorType::Rgba => src.to_vec(),
        png::ColorType::Rgb => src.chunks_exact(3).flat_map(|c| [c[0], c[1], c[2], 255]).collect(),
        png::ColorType::GrayscaleAlpha => src.chunks_exact(2).flat_map(|c| [c[0], c[0], c[0], c[1]]).collect(),
        png::ColorType::Grayscale => src.iter().flat_map(|&g| [g, g, g, 255]).collect(),
        png::ColorType::Indexed => return Err("indexed PNG not expanded".into()),
    };
    if rgba.len() != px * 4 {
        return Err("unexpected PNG layout".into());
    }
    Ok((w, h, rgba))
}

/// A packed CF_DIBV5 block: BITMAPV5HEADER (124 bytes) + bottom-up 32-bit BGRA rows.
pub fn dibv5(w: u32, h: u32, rgba: &[u8], dpi: u32) -> Vec<u8> {
    let ppm = (dpi as f64 / 0.0254).round() as i32;
    let size = w as usize * h as usize * 4;
    let mut out = Vec::with_capacity(124 + size);
    let u32le = |v: u32, o: &mut Vec<u8>| o.extend_from_slice(&v.to_le_bytes());
    let i32le = |v: i32, o: &mut Vec<u8>| o.extend_from_slice(&v.to_le_bytes());
    u32le(124, &mut out); // bV5Size
    i32le(w as i32, &mut out); // bV5Width
    i32le(h as i32, &mut out); // bV5Height (positive: bottom-up)
    out.extend_from_slice(&1u16.to_le_bytes()); // bV5Planes
    out.extend_from_slice(&32u16.to_le_bytes()); // bV5BitCount
    u32le(3, &mut out); // bV5Compression = BI_BITFIELDS
    u32le(size as u32, &mut out); // bV5SizeImage
    i32le(ppm, &mut out); // bV5XPelsPerMeter
    i32le(ppm, &mut out); // bV5YPelsPerMeter
    u32le(0, &mut out); // bV5ClrUsed
    u32le(0, &mut out); // bV5ClrImportant
    u32le(0x00FF_0000, &mut out); // red mask
    u32le(0x0000_FF00, &mut out); // green mask
    u32le(0x0000_00FF, &mut out); // blue mask
    u32le(0xFF00_0000, &mut out); // alpha mask
    u32le(0x7352_4742, &mut out); // bV5CSType = LCS_sRGB
    out.extend_from_slice(&[0u8; 36]); // bV5Endpoints
    out.extend_from_slice(&[0u8; 12]); // gamma red/green/blue
    u32le(4, &mut out); // bV5Intent = LCS_GM_IMAGES
    u32le(0, &mut out); // bV5ProfileData
    u32le(0, &mut out); // bV5ProfileSize
    u32le(0, &mut out); // bV5Reserved
    debug_assert_eq!(out.len(), 124);
    let row = w as usize * 4;
    for y in (0..h as usize).rev() {
        for px in rgba[y * row..(y + 1) * row].chunks_exact(4) {
            out.extend_from_slice(&[px[2], px[1], px[0], px[3]]);
        }
    }
    out
}

#[cfg(windows)]
pub fn write_png(png_bytes: &[u8], dpi: u32) -> Result<(), String> {
    use std::ptr::{copy_nonoverlapping, null_mut};
    use windows_sys::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, OpenClipboard, RegisterClipboardFormatW, SetClipboardData};
    use windows_sys::Win32::Foundation::GlobalFree;
    use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    const CF_DIBV5: u32 = 17;

    let (w, h, rgba) = decode_rgba(png_bytes)?;
    let dib = dibv5(w, h, &rgba, dpi);

    unsafe fn put(format: u32, data: &[u8]) -> Result<(), String> {
        let mem = GlobalAlloc(GMEM_MOVEABLE, data.len());
        if mem.is_null() {
            return Err("GlobalAlloc failed".into());
        }
        let p = GlobalLock(mem) as *mut u8;
        if p.is_null() {
            GlobalFree(mem);
            return Err("GlobalLock failed".into());
        }
        copy_nonoverlapping(data.as_ptr(), p, data.len());
        GlobalUnlock(mem);
        // On success the clipboard owns the memory.
        if SetClipboardData(format, mem).is_null() {
            GlobalFree(mem);
            return Err("SetClipboardData failed".into());
        }
        Ok(())
    }

    unsafe {
        // Another app may hold the clipboard for a moment: retry briefly.
        let mut opened = false;
        for _ in 0..10 {
            if OpenClipboard(null_mut()) != 0 {
                opened = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        if !opened {
            return Err("clipboard is busy".into());
        }
        let result = (|| {
            if EmptyClipboard() == 0 {
                return Err("EmptyClipboard failed".to_string());
            }
            let name: Vec<u16> = "PNG".encode_utf16().chain(Some(0)).collect();
            let png_format = RegisterClipboardFormatW(name.as_ptr());
            // Order matters: apps take the first format they understand.
            if png_format != 0 {
                put(png_format, png_bytes)?;
            }
            put(CF_DIBV5, &dib)
        })();
        CloseClipboard();
        result
    }
}

#[cfg(not(windows))]
pub fn write_png(_png_bytes: &[u8], _dpi: u32) -> Result<(), String> {
    Err("unsupported".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 1×1 RGBA PNG with pixel (0x11, 0x22, 0x33, 0xFF)... generated in the test instead of embedded.
    fn encode(w: u32, h: u32, rgba: &[u8]) -> Vec<u8> {
        let mut out = Vec::new();
        {
            let mut enc = png::Encoder::new(&mut out, w, h);
            enc.set_color(png::ColorType::Rgba);
            enc.set_depth(png::BitDepth::Eight);
            enc.write_header().unwrap().write_image_data(rgba).unwrap();
        }
        out
    }

    #[test]
    fn decodes_rgba() {
        let px = [1, 2, 3, 255, 4, 5, 6, 128];
        let (w, h, rgba) = decode_rgba(&encode(2, 1, &px)).unwrap();
        assert_eq!((w, h), (2, 1));
        assert_eq!(rgba, px);
    }

    #[test]
    fn dib_is_bottom_up_bgra_with_density() {
        // 1 column, 2 rows: top red, bottom blue.
        let rgba = [255, 0, 0, 255, 0, 0, 255, 255];
        let d = dibv5(1, 2, &rgba, 192);
        assert_eq!(d.len(), 124 + 8);
        assert_eq!(u32::from_le_bytes(d[0..4].try_into().unwrap()), 124);
        assert_eq!(i32::from_le_bytes(d[24..28].try_into().unwrap()), 7559);
        // First stored row is the bottom one (blue), in BGRA order.
        assert_eq!(&d[124..128], &[255, 0, 0, 255]);
        assert_eq!(&d[128..132], &[0, 0, 255, 255]);
    }

    #[test]
    fn rejects_garbage() {
        assert!(decode_rgba(&[1, 2, 3]).is_err());
    }
}
