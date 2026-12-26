use super::{
    live_drafts::{validate_write, RecoveryRevision},
    session_commands::{restore, save_current_session, SessionRequest},
    session_store::SessionStore,
    storage, FileSessions,
};
use serde_json::{json, Value};
use std::fs;

struct Fixture {
    folder: tempfile::TempDir,
    state: FileSessions,
    store: SessionStore,
}
impl Fixture {
    fn new() -> Self {
        let folder = tempfile::tempdir().unwrap();
        let state = FileSessions::default();
        let mut store = SessionStore::load(folder.path().join("tabs.json"));
        restore(&state, &mut store).unwrap();
        let path = folder.path().join("source.txt");
        let mut bytes = vec![0xff, 0xfe];
        for unit in "original\r\n文本\r\n".encode_utf16() {
            bytes.extend(unit.to_le_bytes());
        }
        fs::write(&path, bytes).unwrap();
        let (record, _) = storage::read_document(&path, None).unwrap();
        state.0.lock().unwrap().insert("file".into(), record);
        Self {
            folder,
            state,
            store,
        }
    }
    fn version(&self) -> String {
        self.state.0.lock().unwrap()["file"].version.clone()
    }
    fn mirror(&mut self, draft: Option<Value>) -> Result<(), super::FileError> {
        let mut file = json!({"kind":"file","id":"file","name":"source.txt","pinned":true});
        if let Some(draft) = draft {
            file["draft"] = draft;
        }
        let request = serde_json::from_value(json!({
            "epoch":self.store.epoch,"activeId":"file","items":[file]
        }))
        .unwrap();
        save_current_session(&self.state, &mut self.store, request)
    }
    fn text(&self, text: &str, revision: u64) -> Value {
        json!({"kind":"text","text":text,"version":self.version(),"revision":revision,"eol":"CRLF"})
    }
    fn restored(&mut self) -> Value {
        serde_json::to_value(restore(&self.state, &mut self.store).unwrap()).unwrap()
    }
    fn save_snapshot(&mut self, text: &str, revision: u64) {
        let path = self.folder.path().join("source.txt");
        let snapshots = super::snapshots::FileSnapshots(std::sync::Mutex::new(
            super::snapshots::SnapshotStore::load(
                self.folder.path().join("history"),
                self.folder.path().join("preferences.json"),
            ),
        ));
        let request = serde_json::from_value(
            json!({"id":"file","name":"source.txt","text":text,"encoding":"utf-16le",
            "saveAs":false,"version":self.version()}),
        )
        .unwrap();
        super::commands::save_to_path(&self.state, &snapshots, request, Some(path), false)
            .unwrap()
            .unwrap();
        self.store.file_drafts.note_saved(
            "file",
            Some(RecoveryRevision {
                epoch: self.store.epoch.clone(),
                revision,
            }),
        );
    }
}

#[test]
fn disk_drafts_restore_latest_text_with_original_encoding_bom_baseline_and_no_disk_write() {
    let mut f = Fixture::new();
    let bytes = fs::read(f.folder.path().join("source.txt")).unwrap();
    f.mirror(Some(f.text("edited\r\n内容\r\n", 3))).unwrap();
    let result = f.restored();
    let file = &result["documents"][0];
    assert_eq!(file["text"], "edited\r\n内容\r\n");
    assert_eq!(file["savedText"], "original\r\n文本\r\n");
    assert_eq!(file["encoding"], "utf-16le");
    assert_eq!(file["bom"], true);
    assert_eq!(file["eol"], "CRLF");
    assert_eq!(file["readOnlyInEditor"], false);
    assert_eq!(file["id"], "file");
    assert_eq!(fs::read(f.folder.path().join("source.txt")).unwrap(), bytes);
}

#[test]
fn metadata_only_updates_keep_the_native_body_and_an_explicit_saved_marker_clears_it() {
    let mut f = Fixture::new();
    f.mirror(Some(f.text("keep this draft", 4))).unwrap();
    f.mirror(None).unwrap();
    assert_eq!(f.restored()["documents"][0]["text"], "keep this draft");
    f.mirror(Some(
        json!({"kind":"saved","version":f.version(),"revision":1,"eol":"CRLF"}),
    ))
    .unwrap();
    let file = &f.restored()["documents"][0];
    assert_eq!(file["text"], "original\r\n文本\r\n");
    assert!(file["savedText"].is_null());
}

#[test]
fn an_older_mirror_cannot_resurrect_text_after_a_save_even_when_the_saved_hash_did_not_change() {
    let mut f = Fixture::new();
    f.mirror(Some(f.text("older intermediate text", 4)))
        .unwrap();
    f.store.file_drafts.note_saved(
        "file",
        Some(RecoveryRevision {
            epoch: f.store.epoch.clone(),
            revision: 5,
        }),
    );
    let result = f.restored();
    assert_eq!(result["documents"][0]["text"], "original\r\n文本\r\n");
    assert!(result["documents"][0]["savedText"].is_null());
}

#[test]
fn a_newer_mirrored_revision_survives_a_late_successful_save_of_an_older_snapshot() {
    let mut f = Fixture::new();
    f.mirror(Some(f.text("newest unsaved text", 9))).unwrap();
    f.save_snapshot("successfully saved snapshot", 8);
    let file = &f.restored()["documents"][0];
    assert_eq!(file["text"], "newest unsaved text");
    assert_eq!(file["savedText"], "successfully saved snapshot");
    assert_eq!(file["version"], f.version());
    assert_eq!(
        String::from_utf16(
            &fs::read(f.folder.path().join("source.txt")).unwrap()[2..]
                .chunks_exact(2)
                .map(|pair| u16::from_le_bytes([pair[0], pair[1]]))
                .collect::<Vec<_>>()
        )
        .unwrap(),
        "successfully saved snapshot"
    );
}

#[test]
fn a_successful_save_wins_over_equal_or_older_mirrored_revisions() {
    for revision in [7, 8] {
        let mut f = Fixture::new();
        f.mirror(Some(f.text("stale candidate", revision))).unwrap();
        f.save_snapshot("last successful save", 8);
        let file = &f.restored()["documents"][0];
        assert_eq!(file["text"], "last successful save");
        assert!(file["savedText"].is_null());
    }
}

#[test]
fn an_untitled_tab_just_saved_as_a_file_is_recovered_as_that_file_with_only_newer_typing_dirty() {
    for revision in [7, 8, 9] {
        let mut f = Fixture::new();
        let epoch = f.store.epoch.clone();
        let request: SessionRequest = serde_json::from_value(json!({"epoch":epoch,"activeId":"converted","items":[
            {"kind":"untitled","id":"converted","name":"Untitled","text":"newer typing","savedText":"","encoding":"utf-8",
                "eol":"LF","pinned":false,"revision":revision}
        ]})).unwrap();
        save_current_session(&f.state, &mut f.store, request).unwrap();
        let path = f.folder.path().join("converted.txt");
        fs::write(&path, "saved snapshot").unwrap();
        let (record, _) = storage::read_document(&path, None).unwrap();
        f.state.0.lock().unwrap().insert("converted".into(), record);
        f.store
            .file_drafts
            .note_saved("converted", Some(RecoveryRevision { epoch, revision: 8 }));
        let file = &f.restored()["documents"][0];
        assert_eq!(file["name"], "converted.txt");
        assert!(file["path"].is_string());
        assert_eq!(
            file["text"],
            if revision > 8 {
                "newer typing"
            } else {
                "saved snapshot"
            }
        );
        assert_eq!(file["savedText"].is_string(), revision > 8);
    }
}

#[test]
fn stale_revisions_and_malformed_drafts_leave_the_previous_live_copy_intact() {
    let mut f = Fixture::new();
    f.mirror(Some(f.text("latest", 9))).unwrap();
    assert_eq!(
        f.mirror(Some(f.text("stale", 8))).unwrap_err().code,
        "documentChanged"
    );
    let mut invalid = f.text("bad", 10);
    invalid["eol"] = "unknown".into();
    assert_eq!(f.mirror(Some(invalid)).unwrap_err().code, "session");
    assert_eq!(f.restored()["documents"][0]["text"], "latest");
    assert!(validate_write(
        "new-renderer",
        Some(&RecoveryRevision {
            epoch: "old-renderer".into(),
            revision: 10
        })
    )
    .is_err());
}
