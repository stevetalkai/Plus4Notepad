// Match main's editor-process recovery: at most three automatic reloads in a
// minute. The native document and comparison stores survive the renderer and
// supply its last acknowledged drafts when the new page restores its session.
use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};

#[derive(Default)]
struct RestartBudget {
    failures: VecDeque<Instant>,
}

impl RestartBudget {
    fn request(&mut self, now: Instant) -> bool {
        while self
            .failures
            .front()
            .is_some_and(|time| now.saturating_duration_since(*time) >= Duration::from_secs(60))
        {
            self.failures.pop_front();
        }
        if self.failures.len() >= 3 {
            return false;
        }
        self.failures.push_back(now);
        true
    }
}

#[cfg(windows)]
fn editor_exited(
    kind: webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_PROCESS_FAILED_KIND,
) -> bool {
    kind == webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
}

#[cfg(windows)]
pub fn install(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    use std::sync::{Arc, Mutex};
    use tauri::Manager;
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::COREWEBVIEW2_PROCESS_FAILED_KIND,
        ProcessFailedEventHandler,
    };
    let app = window.app_handle().clone();
    let label = window.label().to_owned();
    window.with_webview(move |platform| unsafe {
        let core = match platform.controller().CoreWebView2() {
            Ok(core) => core,
            Err(error) => {
                eprintln!("Cannot install renderer recovery: {error}");
                return;
            }
        };
        let budget = Arc::new(Mutex::new(RestartBudget::default()));
        let handler = ProcessFailedEventHandler::create(Box::new(move |_sender, args| {
            let Some(args) = args else {
                return Ok(());
            };
            let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
            args.ProcessFailedKind(&mut kind)?;
            // Temporary unresponsiveness, GPU and iframe failures must not
            // discard a healthy main document by reloading the whole editor.
            if !editor_exited(kind) {
                return Ok(());
            }
            if !budget
                .lock()
                .is_ok_and(|mut budget| budget.request(Instant::now()))
            {
                eprintln!("Renderer recovery stopped after repeated failures: {label}");
                return Ok(());
            }
            let app = app.clone();
            let label = label.clone();
            // Leave the COM event callback before asking the UI thread to
            // navigate. Do not send its apartment-bound COM objects to workers.
            tauri::async_runtime::spawn_blocking(move || {
                if let Some(window) = app.get_webview_window(&label) {
                    if let Err(error) = window.reload() {
                        eprintln!("Renderer reload failed for {label}: {error}");
                    }
                }
            });
            Ok(())
        }));
        let mut token = 0;
        if let Err(error) = core.add_ProcessFailed(&handler, &mut token) {
            eprintln!("Cannot subscribe to renderer failures: {error}");
        }
    })
}

pub fn configure(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
    #[cfg(target_os = "macos")]
    {
        use tauri::Manager;
        let budget = std::sync::Mutex::new(RestartBudget::default());
        return builder.on_web_content_process_terminate(move |webview| {
            if let Some(window) = webview.app_handle().get_webview_window(webview.label()) {
                reload(&window, &budget);
            }
        });
    }
    #[cfg(not(target_os = "macos"))]
    builder
}

#[cfg(target_os = "linux")]
pub fn install(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    use webkit2gtk::WebViewExt;
    let handle = window.clone();
    window.with_webview(move |webview| {
        let budget = std::sync::Mutex::new(RestartBudget::default());
        webview
            .inner()
            .connect_web_process_terminated(move |_, _| reload(&handle, &budget));
    })
}

#[cfg(any(target_os = "linux", target_os = "macos"))]
fn reload(window: &tauri::WebviewWindow, budget: &std::sync::Mutex<RestartBudget>) {
    if window.label() == "main"
        && budget
            .lock()
            .is_ok_and(|mut budget| budget.request(Instant::now()))
    {
        let window = window.clone();
        tauri::async_runtime::spawn_blocking(move || {
            if let Err(error) = window.reload() {
                eprintln!("Renderer reload failed: {error}");
            }
        });
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
pub fn install(_window: &tauri::WebviewWindow) -> tauri::Result<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_crash_loop_stops_after_three_reloads_and_recovers_when_the_window_expires() {
        let mut budget = RestartBudget::default();
        let now = Instant::now();
        for second in [0, 1, 2] {
            assert!(budget.request(now + Duration::from_secs(second)));
        }
        assert!(!budget.request(now + Duration::from_secs(3)));
        assert!(!budget.request(now + Duration::from_secs(59)));
        assert!(budget.request(now + Duration::from_secs(60)));
        assert!(!budget.request(now + Duration::from_secs(60)));
        assert!(budget.request(now + Duration::from_secs(61)));
    }
    #[cfg(windows)]
    #[test]
    fn only_a_terminated_editor_renderer_triggers_a_reload() {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        assert!(editor_exited(
            COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
        ));
        for kind in [
            COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED,
            COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE,
            COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED,
            COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED,
        ] {
            assert!(!editor_exited(kind));
        }
    }
}
