#[cfg(windows)]
mod keys;

use crate::files::FileError;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Script {
    text: String,
    whole_document: bool,
    locale: String,
}

#[derive(Default)]
pub struct PrompterState {
    pending: Mutex<Option<Script>>,
    opening: Mutex<()>,
    #[cfg(windows)]
    keys: Mutex<Option<keys::Keys>>,
}

fn unavailable(error: impl std::fmt::Display) -> FileError {
    FileError::new("editorUnavailable", error.to_string())
}

// Never put a document into a URL, an app-wide event or a file.
#[tauri::command(async)]
pub fn open_prompter(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, PrompterState>,
    script: Option<Script>,
    title: String,
) -> Result<(), FileError> {
    if window.label() != "main" || title.len() > 256 {
        return Err(unavailable("invalid prompter host"));
    }
    let _opening = state.opening.lock().map_err(unavailable)?;
    let existing = app.get_webview_window("prompter");
    if let Some(child) = &existing {
        child.set_ignore_cursor_events(false).map_err(unavailable)?;
        child.emit("prompter-unlock", ()).map_err(unavailable)?;
        child.show().map_err(unavailable)?;
        child.unminimize().map_err(unavailable)?;
        child.set_focus().map_err(unavailable)?;
    }
    let Some(script) = script else {
        return Ok(());
    };
    if script.text.trim().is_empty()
        || script.text.encode_utf16().count() > 100_000
        || script.locale.len() > 32
    {
        return Err(unavailable("invalid prompter text"));
    }
    *state.pending.lock().map_err(unavailable)? = Some(script);
    if let Some(child) = existing {
        return child.emit("prompter-refresh", ()).map_err(unavailable);
    }
    let builder = WebviewWindowBuilder::new(
        &app,
        "prompter",
        WebviewUrl::App("index.html?view=prompter".into()),
    )
    .title(title)
    .inner_size(780., 256.)
    .min_inner_size(460., 176.)
    .decorations(false)
    .always_on_top(true)
    .center();
    #[cfg(not(target_os = "macos"))]
    let builder = builder.transparent(true);
    if let Err(error) = builder.build() {
        state.pending.lock().map_err(unavailable)?.take();
        return Err(unavailable(error));
    }
    Ok(())
}

#[tauri::command]
pub fn take_prompter_text(
    window: WebviewWindow,
    state: State<'_, PrompterState>,
) -> Result<Option<Script>, FileError> {
    if window.label() != "prompter" {
        return Err(unavailable("invalid prompter view"));
    }
    Ok(state.pending.lock().map_err(unavailable)?.take())
}

impl PrompterState {
    pub fn closed(&self) {
        if let Ok(mut pending) = self.pending.lock() {
            pending.take();
        }
        #[cfg(windows)]
        if let Ok(mut slot) = self.keys.lock() {
            if let Some(keys) = slot.take() {
                keys.stop();
            }
        }
    }
}

#[tauri::command(async)]
pub fn configure_prompter_keys(
    window: WebviewWindow,
    state: State<'_, PrompterState>,
    bindings: Vec<[u32; 2]>,
) -> Result<bool, FileError> {
    if window.label() != "prompter" {
        return Err(unavailable("invalid prompter view"));
    }
    #[cfg(windows)]
    {
        let mut slot = state.keys.lock().map_err(unavailable)?;
        if window.app_handle().get_webview_window("prompter").is_none() {
            return Ok(false);
        }
        Ok(keys::Keys::replace(&mut slot, window, bindings))
    }
    #[cfg(not(windows))]
    {
        let _ = state;
        Ok(bindings.is_empty())
    }
}
