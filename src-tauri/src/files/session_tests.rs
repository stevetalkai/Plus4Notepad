use super::{
    session_commands::{capture, restore, SessionRequest},
    session_store::{SessionStore, StoredSession, StoredTab},
    storage, FileSessions, MAX_OPEN_DOCUMENTS,
};
use std::fs;

fn request(value: serde_json::Value) -> SessionRequest {
    serde_json::from_value(value).unwrap()
}

#[test]
fn renderer_reload_restores_comparison_and_omitted_updates_keep_it_but_clear_and_release_remove_it()
{
    use super::session_commands::{forget_live_document, save_current_session};
    use serde_json::json;
    let dir = tempfile::tempdir().unwrap();
    let state = FileSessions::default();
    let path = dir.path().join("comparison.json");
    let mut store = SessionStore::load(path.clone());
    let initial = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    let items = json!([{ "kind":"untitled","id":"a","name":"A","text":"latest","savedText":"baseline","encoding":"utf-8","eol":"LF","pinned":false }]);
    let view = json!({"original":{"kind":"document","id":"a","name":"A"},
        "modified":{"kind":"reference","name":"Clipboard","text":"private reference"},"fileName":"A","mode":"inline"});
    save_current_session(
        &state,
        &mut store,
        request(json!({"epoch":initial["epoch"],"items":items,"comparison":{"value":view}})),
    )
    .unwrap();
    assert!(!fs::read_to_string(&path)
        .unwrap()
        .contains("private reference"));
    let first = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert_eq!(first["comparison"], view);
    save_current_session(
        &state,
        &mut store,
        request(json!({"epoch":first["epoch"],"items":items})),
    )
    .unwrap();
    let second = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert_eq!(second["comparison"], view);
    save_current_session(
        &state,
        &mut store,
        request(json!({"epoch":second["epoch"],"items":items,"comparison":{"value":null}})),
    )
    .unwrap();
    let cleared = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert!(cleared["comparison"].is_null());
    save_current_session(
        &state,
        &mut store,
        request(json!({"epoch":cleared["epoch"],"items":items,"comparison":{"value":view}})),
    )
    .unwrap();
    forget_live_document(&mut store, "a");
    assert!(
        serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap()["comparison"].is_null()
    );
    assert!(serde_json::to_value(
        restore(&FileSessions::default(), &mut SessionStore::load(path)).unwrap()
    )
    .unwrap()["comparison"]
        .is_null());
}

#[test]
fn renderer_reload_retains_group_mapping_and_focus_but_removal_drops_released_references() {
    use super::session_commands::{forget_live_document, save_current_session};
    let dir = tempfile::tempdir().unwrap();
    let state = FileSessions::default();
    let mut store = SessionStore::load(dir.path().join("groups.json"));
    let initial = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    let groups = serde_json::json!({"layout":"grid","documentIds":["a","b","a"],"focusedGroup":4});
    save_current_session(&state, &mut store, request(serde_json::json!({
        "epoch":initial["epoch"],"activeId":"a","editorGroups":groups,"items":[
            {"kind":"untitled","id":"a","name":"A","text":"body A","savedText":"","encoding":"utf-8","eol":"LF","pinned":false},
            {"kind":"untitled","id":"b","name":"B","text":"body B","savedText":"","encoding":"utf-8","eol":"LF","pinned":false}
        ]
    }))).unwrap();
    let first = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    let second = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert_eq!(first["editorGroups"], groups);
    assert_eq!(second["editorGroups"], groups);
    assert_ne!(first["epoch"], second["epoch"]);
    forget_live_document(&mut store, "a");
    let removed = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert_eq!(
        removed["editorGroups"],
        serde_json::json!({"layout":"grid","documentIds":[null,"b",null],"focusedGroup":1})
    );
    assert_eq!(removed["documents"].as_array().unwrap().len(), 1);
}

#[test]
fn group_capture_rejects_unknown_private_hidden_and_empty_focused_targets() {
    let state = FileSessions::default();
    let item = serde_json::json!({"kind":"untitled","id":"a","name":"A","text":"body","savedText":"","encoding":"utf-8","eol":"LF","pinned":false});
    for groups in [
        serde_json::json!({"layout":"grid","documentIds":["private-comparison",null,null],"focusedGroup":1}),
        serde_json::json!({"layout":"rows","documentIds":[null,null,"a"],"focusedGroup":1}),
        serde_json::json!({"layout":"single","documentIds":[null,null,null],"focusedGroup":2}),
        serde_json::json!({"layout":"grid","documentIds":[null,null,null],"focusedGroup":4}),
    ] {
        assert!(capture(
            &state,
            request(serde_json::json!({"items":[item],"editorGroups":groups}))
        )
        .is_err());
    }
    for groups in [
        serde_json::json!({"layout":"unknown","documentIds":[null,null,null],"focusedGroup":1}),
        serde_json::json!({"layout":"grid","documentIds":[null],"focusedGroup":1}),
    ] {
        assert!(serde_json::from_value::<SessionRequest>(
            serde_json::json!({"items":[item],"editorGroups":groups})
        )
        .is_err());
    }
}
fn draft(name: &str, text: &str) -> StoredTab {
    StoredTab::Untitled {
        name: name.into(),
        text: text.into(),
        saved_text: "".into(),
        encoding: "gbk".into(),
        eol: "CRLF".into(),
        pinned: true,
    }
}

#[test]
fn disk_restart_restores_current_bytes_draft_baseline_order_pin_and_main_active_rule() {
    let dir = tempfile::tempdir().unwrap();
    let disk = dir.path().join("source.txt");
    fs::write(&disk, "original").unwrap();
    let state = FileSessions::default();
    let (record, _) = storage::read_document(&disk, None).unwrap();
    state.0.lock().unwrap().insert("disk-id".into(), record);
    let session = capture(&state, request(serde_json::json!({"activeId":"draft-id","items":[
        {"kind":"file","id":"disk-id","name":"source.txt","pinned":true},
        {"kind":"untitled","id":"draft-id","name":"Untitled-7","text":"草稿\r\n中文","savedText":"原文","encoding":"gbk","eol":"CRLF","pinned":false}
    ]}))).unwrap();
    assert_eq!(session.active_index, 1); // Preserve the selected draft.
    let config = dir.path().join("config/open-tabs-session.json");
    let mut store = SessionStore::load(config.clone());
    assert!(store.save(&session).is_err()); // Startup must finish before saving an empty record.
    restore(&FileSessions::default(), &mut store).unwrap();
    store.save(&session).unwrap();
    fs::write(&disk, "new disk 中文").unwrap();
    let mut restarted = SessionStore::load(config);
    let fresh_state = FileSessions::default();
    let result = serde_json::to_value(restore(&fresh_state, &mut restarted).unwrap()).unwrap();
    assert_eq!(result["documents"][0]["text"], "new disk 中文");
    assert_eq!(result["documents"][0]["pinned"], true);
    assert_eq!(result["documents"][1]["text"], "草稿\r\n中文");
    assert_eq!(result["documents"][1]["savedText"], "原文");
    assert_eq!(result["documents"][1]["encoding"], "gbk");
    assert_eq!(result["activeId"], result["documents"][1]["id"]);
    assert_eq!(fresh_state.0.lock().unwrap().len(), 1);
    let again = serde_json::to_value(restore(&fresh_state, &mut restarted).unwrap()).unwrap();
    assert_eq!(again["documents"], result["documents"]);
    assert_ne!(again["epoch"], result["epoch"]);
}

#[test]
fn renderer_reload_reuses_visible_file_ids_and_latest_untitled_drafts_but_excludes_private_handles()
{
    use super::session_commands::save_current_session;
    let dir = tempfile::tempdir().unwrap();
    let state = FileSessions::default();
    let mut store = SessionStore::load(dir.path().join("tabs.json"));
    let initial = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    for id in ["visible", "private-comparison"] {
        let path = dir.path().join(format!("{id}.txt"));
        fs::write(&path, id).unwrap();
        let (record, _) = storage::read_document(&path, None).unwrap();
        state.0.lock().unwrap().insert(id.into(), record);
    }
    save_current_session(&state, &mut store, request(serde_json::json!({
        "epoch": initial["epoch"], "activeId":"draft", "items":[
            {"kind":"file","id":"visible","name":"visible.txt","pinned":true},
            {"kind":"untitled","id":"draft","name":"Untitled-1","text":"newest draft\r\n","savedText":"baseline","encoding":"utf-8","eol":"CRLF","pinned":false}
        ]
    }))).unwrap();
    let reloaded = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert_eq!(reloaded["documents"].as_array().unwrap().len(), 2);
    assert_eq!(reloaded["documents"][0]["id"], "visible");
    assert_eq!(reloaded["documents"][0]["text"], "visible");
    assert_eq!(reloaded["documents"][0]["pinned"], true);
    assert_eq!(reloaded["documents"][1]["text"], "newest draft\r\n");
    assert_eq!(reloaded["documents"][1]["savedText"], "baseline");
    assert_eq!(reloaded["activeId"], "draft");
    assert_eq!(state.0.lock().unwrap().len(), 2);
}

#[test]
fn stale_renderer_session_writes_cannot_replace_a_recovered_session_or_its_disk_record() {
    use super::session_commands::save_current_session;
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("tabs.json");
    let state = FileSessions::default();
    let mut store = SessionStore::load(path.clone());
    let first = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    let capture = |epoch| {
        request(
            serde_json::json!({"epoch":epoch,"activeId":"draft","items":[
                {"kind":"untitled","id":"draft","name":"draft","text":"keep me","savedText":"","encoding":"utf-8","eol":"LF","pinned":false}
            ]}),
        )
    };
    save_current_session(&state, &mut store, capture(first["epoch"].clone())).unwrap();
    let bytes = fs::read(&path).unwrap();
    let next = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert_ne!(next["epoch"], first["epoch"]);
    assert_eq!(
        save_current_session(&state, &mut store, capture(first["epoch"].clone()))
            .unwrap_err()
            .code,
        "documentChanged"
    );
    assert_eq!(fs::read(&path).unwrap(), bytes);
    assert_eq!(
        serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap()["documents"][0]["text"],
        "keep me"
    );
}

#[test]
fn a_closed_untitled_tab_is_not_resurrected_before_the_next_persistence_debounce() {
    use super::session_commands::{forget_live_document, save_current_session};
    let dir = tempfile::tempdir().unwrap();
    let state = FileSessions::default();
    let mut store = SessionStore::load(dir.path().join("tabs.json"));
    let first = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    save_current_session(&state, &mut store, request(serde_json::json!({"epoch":first["epoch"],"items":[
        {"kind":"untitled","id":"draft","name":"closed","text":"closed draft","savedText":"","encoding":"utf-8","eol":"LF","pinned":false}
    ]}))).unwrap();
    forget_live_document(&mut store, "draft");
    let next = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert!(next["documents"].as_array().unwrap().is_empty());
    assert!(next["activeId"].is_null());
}

#[test]
fn missing_files_are_skipped_without_losing_other_drafts_or_the_active_mapping() {
    let dir = tempfile::tempdir().unwrap();
    let config = dir.path().join("tabs.json");
    let session = StoredSession {
        view: None,
        tab_ids: vec![],
        version: 1,
        active_index: 2,
        items: vec![
            draft("first", "一"),
            StoredTab::File {
                path: dir.path().join("missing.txt"),
                name: "missing.txt".into(),
                pinned: false,
            },
            draft("last", "二"),
        ],
    };
    fs::write(&config, serde_json::to_vec(&session).unwrap()).unwrap();
    let mut store = SessionStore::load(config);
    let result =
        serde_json::to_value(restore(&FileSessions::default(), &mut store).unwrap()).unwrap();
    assert_eq!(result["documents"].as_array().unwrap().len(), 2);
    assert_eq!(result["activeId"], result["documents"][1]["id"]);
    assert!(result["warning"].as_str().unwrap().contains("missing.txt"));
}

#[test]
fn corrupt_or_unsupported_records_are_retained_when_frontend_attempts_to_save() {
    let dir = tempfile::tempdir().unwrap();
    for original in ["broken {", "{\"version\":2,\"activeIndex\":0,\"items\":[]}"] {
        let config = dir.path().join("tabs.json");
        fs::write(&config, original).unwrap();
        let mut store = SessionStore::load(config.clone());
        let result =
            serde_json::to_value(restore(&FileSessions::default(), &mut store).unwrap()).unwrap();
        assert!(result["warning"].is_string());
        assert!(store
            .save(&StoredSession {
                view: None,
                tab_ids: vec![],
                version: 1,
                active_index: 0,
                items: vec![]
            })
            .is_err());
        assert_eq!(fs::read_to_string(config).unwrap(), original);
    }
}

#[test]
fn capture_only_accepts_known_file_ids_and_rejects_paths_duplicates_and_invalid_formats() {
    let state = FileSessions::default();
    let unknown = request(
        serde_json::json!({"activeId":"unknown","items":[{"kind":"file","id":"unknown","name":"file.txt","pinned":false}]}),
    );
    assert_eq!(
        capture(&state, unknown).unwrap_err().code,
        "missingDocument"
    );
    let arbitrary_path = serde_json::json!({"items":[{"kind":"file","id":"unknown","path":"/private/secret","name":"file.txt","pinned":false}]});
    assert!(serde_json::from_value::<SessionRequest>(arbitrary_path).is_err());
    let item = serde_json::json!({"kind":"untitled","id":"draft","name":"draft","text":"中文","savedText":"","encoding":"utf-8","eol":"LF","pinned":false});
    assert!(capture(
        &state,
        request(serde_json::json!({"items":[item.clone(),item.clone()]}))
    )
    .is_err());
    let mut invalid = item.clone();
    invalid["encoding"] = "unsupported".into();
    assert!(capture(&state, request(serde_json::json!({"items":[invalid]}))).is_err());
    assert!(capture(
        &state,
        request(serde_json::json!({"items":vec![item;MAX_OPEN_DOCUMENTS + 1]}))
    )
    .is_err());
}

#[test]
fn one_hundred_tabs_survive_restart_and_one_more_is_rejected() {
    let dir = tempfile::tempdir().unwrap();
    let state = FileSessions::default();
    let items: Vec<_> = (0..MAX_OPEN_DOCUMENTS)
        .map(|index| {
            serde_json::json!({"kind":"untitled","id":format!("draft-{index}"),
            "name":format!("Untitled-{index}"),"text":format!("草稿 {index}"),"savedText":"",
            "encoding":"utf-8","eol":"LF","pinned":true})
        })
        .collect();
    let session = capture(&state, request(serde_json::json!({"items":items}))).unwrap();
    let path = dir.path().join("tabs.json");
    let mut store = SessionStore::load(path.clone());
    restore(&state, &mut store).unwrap();
    store.save(&session).unwrap();
    let mut restarted = SessionStore::load(path);
    let result = serde_json::to_value(restore(&state, &mut restarted).unwrap()).unwrap();
    assert_eq!(result["documents"].as_array().unwrap().len(), 100);
    assert_eq!(result["documents"][99]["text"], "草稿 99");
    let mut extra = items.clone();
    let mut last = items[0].clone();
    last["id"] = "overflow".into();
    extra.push(last);
    assert_eq!(
        capture(&state, request(serde_json::json!({"items":extra})))
            .unwrap_err()
            .code,
        "tabLimit"
    );
}

#[test]
fn failed_replace_retains_the_previous_record_and_successful_empty_session_removes_closed_tabs() {
    let dir = tempfile::tempdir().unwrap();
    let config = dir.path().join("tabs.json");
    let mut store = SessionStore::load(config.clone());
    restore(&FileSessions::default(), &mut store).unwrap();
    let session = StoredSession {
        view: None,
        tab_ids: vec![],
        version: 1,
        active_index: 0,
        items: vec![draft("draft", "恢复内容")],
    };
    store.save(&session).unwrap();
    let original = fs::read(&config).unwrap();
    let invalid = StoredSession {
        view: None,
        tab_ids: vec![],
        version: 2,
        ..session.clone()
    };
    assert!(store.save(&invalid).is_err());
    assert_eq!(fs::read(&config).unwrap(), original);
    store
        .save(&StoredSession {
            view: None,
            tab_ids: vec![],
            version: 1,
            active_index: 0,
            items: vec![],
        })
        .unwrap();
    assert!(SessionStore::load(config).loaded.unwrap().items.is_empty());
    let broken = dir.path().join("destination-is-directory");
    fs::create_dir(&broken).unwrap();
    let marker = broken.join("preserved");
    fs::write(&marker, "untouched").unwrap();
    let mut bad = SessionStore::load(broken);
    bad.restored = true;
    assert!(bad.save(&session).is_err());
    assert_eq!(fs::read_to_string(marker).unwrap(), "untouched");
}

#[test]
fn active_missing_file_uses_main_index_fallback_and_duplicate_paths_are_not_opened_twice() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("same.txt");
    fs::write(&path, "same").unwrap();
    let file = StoredTab::File {
        path,
        name: "same.txt".into(),
        pinned: false,
    };
    let config = dir.path().join("tabs.json");
    fs::write(
        &config,
        serde_json::to_vec(&StoredSession {
            view: None,
            tab_ids: vec![],
            version: 1,
            active_index: 1,
            items: vec![
                file.clone(),
                StoredTab::File {
                    path: dir.path().join("missing"),
                    name: "missing".into(),
                    pinned: false,
                },
                file,
                draft("last", "草稿"),
            ],
        })
        .unwrap(),
    )
    .unwrap();
    let mut store = SessionStore::load(config);
    let result =
        serde_json::to_value(restore(&FileSessions::default(), &mut store).unwrap()).unwrap();
    assert_eq!(result["documents"].as_array().unwrap().len(), 2);
    assert_eq!(result["activeId"], result["documents"][1]["id"]);
}

#[cfg(unix)]
#[test]
fn denied_temporary_file_creation_keeps_the_previous_session_bytes() {
    use std::os::unix::fs::PermissionsExt;
    if unsafe { libc::geteuid() } == 0 {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let parent = dir.path().join("config");
    fs::create_dir(&parent).unwrap();
    let path = parent.join("tabs.json");
    let mut store = SessionStore::load(path.clone());
    restore(&FileSessions::default(), &mut store).unwrap();
    let previous = StoredSession {
        view: None,
        tab_ids: vec![],
        version: 1,
        active_index: 0,
        items: vec![draft("draft", "原恢复内容")],
    };
    store.save(&previous).unwrap();
    let bytes = fs::read(&path).unwrap();
    fs::set_permissions(&parent, fs::Permissions::from_mode(0o555)).unwrap();
    let failed = store.save(&StoredSession {
        view: None,
        tab_ids: vec![],
        version: 1,
        active_index: 0,
        items: vec![],
    });
    fs::set_permissions(&parent, fs::Permissions::from_mode(0o755)).unwrap();
    assert!(failed.is_err());
    assert_eq!(fs::read(&path).unwrap(), bytes);
}

#[test]
fn edited_file_draft_keeps_its_baseline_and_survives_removing_the_original() {
    for deleted in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("report.txt");
        fs::write(&path, b"before").unwrap();
        let (record, _) = storage::read_document(&path, None).unwrap();
        let version = record.version.clone();
        let state = FileSessions::default();
        state.0.lock().unwrap().insert("old".into(), record);
        let manifest=capture(&state,request(serde_json::json!({"activeId":"old","items":[{"kind":"draft","id":"old","name":"report.txt",
            "pinned":true,"version":version,"contents":{"encoding":"utf-8","eol":"LF","text":"my unsaved edits"}}]}))).unwrap();
        let config = dir.path().join("session.json");
        fs::write(&config, serde_json::to_vec(&manifest).unwrap()).unwrap();
        if deleted {
            fs::remove_file(&path).unwrap();
        } else {
            fs::write(&path, b"external edits").unwrap();
        }
        let state = FileSessions::default();
        let restored =
            serde_json::to_value(restore(&state, &mut SessionStore::load(config)).unwrap())
                .unwrap();
        let tab = &restored["documents"][0];
        assert_eq!(tab["text"], "my unsaved edits");
        assert_eq!(tab["restoreDirty"], true);
        if deleted {
            assert!(tab["path"].is_null());
        } else {
            assert_eq!(tab["version"], version);
            assert_eq!(
                storage::write_document(&path, "mine", "utf-8", Some(&version))
                    .unwrap_err()
                    .code,
                "externalChange"
            );
            assert_eq!(fs::read(path).unwrap(), b"external edits");
        }
    }
}

#[test]
fn a_chunked_draft_survives_renderer_and_app_restarts_without_persisting_comparison_text() {
    use super::{
        drafts::{DraftRef, Drafts},
        session_commands::save_current_session,
    };
    use serde_json::json;

    let dir = tempfile::tempdir().unwrap();
    let manifest = dir.path().join("session.json");
    let path = dir.path().join("notes.txt");
    fs::write(&path, "saved bytes").unwrap();
    let (record, _) = storage::read_document(&path, None).unwrap();
    let version = record.version.clone();
    let token = uuid::Uuid::new_v4();
    let text = "unsaved bytes";
    fs::write(dir.path().join(format!("{token}.utf8")), text).unwrap();
    let draft = DraftRef {
        token,
        bytes: text.len() as u64,
    };
    let drafts = Drafts::new(dir.path().into());

    let state = FileSessions::default();
    let mut store = SessionStore::load(manifest.clone());
    let initial = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    state.0.lock().unwrap().insert("notes".into(), record);
    let snapshot = json!({
        "epoch":initial["epoch"], "activeId":"notes",
        "editorGroups":{"layout":"columns","documentIds":["notes",null,null],"focusedGroup":2},
        "view":{"layout":"columns","groups":{"primary":"notes","secondary":"notes"},
            "focusedRole":"secondary","comparison":{"originalText":"private clipboard"}},
        "items":[{"kind":"draft","id":"notes","name":"notes.txt","pinned":true,
            "version":version, "revision":2,
            "contents":{"encoding":"utf-8","eol":"LF","streamed":true,"draft":draft}}]
    });
    save_current_session(&state, &mut store, request(snapshot.clone())).unwrap();

    let live = serde_json::to_value(restore(&state, &mut store).unwrap()).unwrap();
    assert_ne!(live["epoch"], initial["epoch"]);
    assert_eq!(live["documents"][0]["id"], "notes");
    assert_eq!(live["documents"][0]["draft"], json!(draft));
    assert_eq!(live["editorGroups"]["focusedGroup"], 2);
    assert_eq!(
        live["view"]["comparison"]["originalText"],
        "private clipboard"
    );
    assert!(save_current_session(&state, &mut store, request(snapshot)).is_err());

    let state = FileSessions::default();
    let cold =
        serde_json::to_value(restore(&state, &mut SessionStore::load(manifest)).unwrap()).unwrap();
    let restored = &cold["documents"][0];
    assert_ne!(restored["id"], "notes");
    assert_eq!(cold["view"]["groups"]["secondary"], restored["id"]);
    assert_eq!(restored["draft"], json!(draft));
    assert_eq!(restored["restoreDirty"], true);
    assert_eq!(restored["streamed"], true);
    assert!(cold["view"]["comparison"].is_null());
    drafts.verify(&draft).unwrap();
    assert_eq!(fs::read_to_string(path).unwrap(), "saved bytes");
}
