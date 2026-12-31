/// Total installed RAM. An unavailable measurement must not be taken as zero.
#[tauri::command]
pub fn physical_memory_bytes() -> Option<u64> {
    #[cfg(unix)]
    {
        // SAFETY: both queries return integer values and take no pointers.
        let pages = unsafe { libc::sysconf(libc::_SC_PHYS_PAGES) };
        let bytes = unsafe { libc::sysconf(libc::_SC_PAGESIZE) };
        if pages <= 0 || bytes <= 0 {
            return None;
        }
        (pages as u64).checked_mul(bytes as u64)
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
        let mut status = MEMORYSTATUSEX {
            dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
            ..Default::default()
        };
        // SAFETY: the size and lifetime of the output buffer match the Windows API.
        (unsafe { GlobalMemoryStatusEx(&mut status) } != 0).then_some(status.ullTotalPhys)
    }
}

/// A hint for the unused welcome screen only. WebView2 continues processing
/// events, including files opened from Explorer and native menu commands.
#[tauri::command]
pub fn set_welcome_idle(window: tauri::WebviewWindow, idle: bool) {
    #[cfg(windows)]
    {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
        };
        use windows_core::Interface;

        if window.label() != "main" {
            return;
        }
        let _ = window.with_webview(move |platform| {
            // SAFETY: the controller belongs to this WebView and is accessed on
            // its UI thread. Older runtimes may not implement this interface.
            unsafe {
                let Ok(core) = platform.controller().CoreWebView2() else {
                    return;
                };
                let Ok(view) = core.cast::<ICoreWebView2_19>() else {
                    return;
                };
                let level = if idle {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                };
                let _ = view.SetMemoryUsageTargetLevel(level);
            }
        });
    }
    #[cfg(not(windows))]
    let _ = (window, idle);
}

#[test]
fn reads_physical_memory_in_bytes() {
    assert!(physical_memory_bytes().is_some_and(|bytes| bytes > 0));
}
