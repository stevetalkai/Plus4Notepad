//! Only user-enabled, modified shortcuts while the prompter exists. Windows
//! delivers WM_HOTKEY for these four combinations, no keyboard hook required.
use std::{ptr::null_mut, sync::mpsc, thread};
use tauri::{Emitter, WebviewWindow};
use windows_sys::Win32::{
    System::Threading::GetCurrentThreadId,
    UI::{
        Input::KeyboardAndMouse::{
            RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT,
        },
        WindowsAndMessaging::{GetMessageW, PostThreadMessageW, MSG, WM_HOTKEY, WM_QUIT},
    },
};

pub(super) struct Keys {
    thread: thread::JoinHandle<()>,
    id: u32,
    bindings: Vec<[u32; 2]>,
}

fn allowed(bindings: &[[u32; 2]]) -> bool {
    bindings.len() == 4
        && bindings.iter().enumerate().all(|(index, &[mode, key])| {
            mode < 3
                && matches!(key, 32 | 37..=40 | 48..=57 | 65..=90)
                && !bindings[..index].contains(&[mode, key])
        })
}

impl Keys {
    fn start(window: WebviewWindow, bindings: Vec<[u32; 2]>) -> Option<Self> {
        if !allowed(&bindings) {
            return None;
        }
        let (tx, rx) = mpsc::sync_channel(1);
        let shortcuts = bindings.clone();
        let thread = thread::Builder::new()
            .name("prompter-keys".into())
            .spawn(move || {
                let mut count = 0;
                // SAFETY: all registrations and releases run on this thread.
                // A null HWND directs the messages to the owning thread's queue.
                unsafe {
                    for (i, [mode, key]) in shortcuts.into_iter().enumerate() {
                        let mods = [
                            MOD_CONTROL | MOD_ALT | MOD_SHIFT,
                            MOD_CONTROL | MOD_ALT,
                            MOD_CONTROL | MOD_SHIFT,
                        ][mode as usize];
                        if RegisterHotKey(null_mut(), i as i32 + 1, mods | MOD_NOREPEAT, key) == 0 {
                            break;
                        }
                        count += 1;
                    }
                    if count == 4 && tx.send(GetCurrentThreadId()).is_ok() {
                        let mut msg = MSG::default();
                        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
                            if msg.message == WM_HOTKEY && (1..=4).contains(&msg.wParam) {
                                let _ = window.emit("prompter-key", msg.wParam);
                            }
                        }
                    }
                    for i in 1..=count {
                        UnregisterHotKey(null_mut(), i);
                    }
                }
            })
            .ok()?;
        let id = rx.recv().ok()?;
        Some(Self {
            thread,
            id,
            bindings,
        })
    }

    pub(super) fn stop(self) {
        // SAFETY: the id is returned after RegisterHotKey created the queue.
        if unsafe { PostThreadMessageW(self.id, WM_QUIT, 0, 0) } != 0 {
            let _ = self.thread.join();
        }
    }

    pub(super) fn replace(
        slot: &mut Option<Self>,
        window: WebviewWindow,
        bindings: Vec<[u32; 2]>,
    ) -> bool {
        if slot.as_ref().is_some_and(|old| old.bindings == bindings) {
            return true;
        }
        let previous = slot.take().map(|keys| {
            let bindings = keys.bindings.clone();
            keys.stop();
            bindings
        });
        if bindings.is_empty() {
            return true;
        }
        *slot = Self::start(window.clone(), bindings);
        if slot.is_some() {
            return true;
        }
        *slot = previous.and_then(|keys| Self::start(window, keys));
        false
    }
}

#[test]
fn bindings_reject_arbitrary_keys_duplicates_and_unknown_modifiers() {
    let mut sample = [[0, 32], [0, 37], [0, 39], [0, 76]];
    assert!(allowed(&sample));
    for invalid in [[0, 32], [4, 65], [1, 0], [1, 112]] {
        sample[3] = invalid;
        assert!(!allowed(&sample));
    }
}
