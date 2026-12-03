//! WebView2 availability check (SPEC 2.8). Windows only; a no-op elsewhere.

pub const EXIT_WEBVIEW2_MISSING: i32 = 10;

#[cfg(windows)]
pub fn is_installed() -> bool {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;
    const GUID: &str = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
    let probes = [
        (HKEY_LOCAL_MACHINE, format!(r"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{GUID}")),
        (HKEY_LOCAL_MACHINE, format!(r"SOFTWARE\Microsoft\EdgeUpdate\Clients\{GUID}")),
        (HKEY_CURRENT_USER, format!(r"Software\Microsoft\EdgeUpdate\Clients\{GUID}")),
    ];
    probes.iter().any(|(hive, path)| {
        RegKey::predef(*hive)
            .open_subkey(path)
            .and_then(|k| k.get_value::<String, _>("pv"))
            .map(|v| !v.is_empty() && v != "0.0.0.0")
            .unwrap_or(false)
    })
}

#[cfg(not(windows))]
pub fn is_installed() -> bool {
    true
}

/// Shows the Turkish explanation. This text is intentionally here and not in the i18n files: it must work
/// before any UI (and therefore before WebView2) exists.
#[cfg(windows)]
pub fn show_missing_message() {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
    let title = "Diyagram Oluşturucu başlatılamadı";
    let body = "Diyagram Oluşturucu, Microsoft Edge WebView2 çalışma zamanına ihtiyaç duyar ancak bu bilgisayarda bulunamadı.\n\n\
Lütfen aşağıdaki adresten \"Evergreen\" çalışma zamanını yükleyip uygulamayı yeniden başlatın:\n\
https://developer.microsoft.com/microsoft-edge/webview2/";
    let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let (t, b) = (wide(title), wide(body));
    unsafe {
        MessageBoxW(std::ptr::null_mut(), b.as_ptr(), t.as_ptr(), MB_OK | MB_ICONERROR);
    }
}

#[cfg(not(windows))]
pub fn show_missing_message() {}
