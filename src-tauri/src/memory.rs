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

#[test]
fn reads_physical_memory_in_bytes() {
    assert!(physical_memory_bytes().is_some_and(|bytes| bytes > 0));
}
