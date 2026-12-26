use super::{
    commands::check_window,
    drafts::{Contents, Drafts},
    live_drafts::{DraftUpdate, DraftView, LiveFileDrafts, RecoveredText},
    session_store::{persistent_view, remap_view, OpenTabsSession, StoredSession, StoredTab},
    storage, DocumentFile, FileError, FileRecord, FileSessions, MAX_OPEN_DOCUMENTS,
};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use tauri::{State, WebviewWindow};

#[derive(Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum SessionItemRequest {
    Draft {
        id: String,
        name: String,
        pinned: bool,
        version: Option<String>,
        contents: Contents,
        #[serde(default)]
        revision: Option<u64>,
    },
    File {
        id: String,
        name: String,
        pinned: bool,
        #[serde(default)]
        draft: Option<super::live_drafts::DraftUpdate>,
    },
    Untitled {
        id: String,
        name: String,
        text: String,
        #[serde(rename = "savedText")]
        saved_text: String,
        encoding: String,
        eol: String,
        pinned: bool,
        #[serde(default)]
        revision: Option<u64>,
    },
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SessionRequest {
    #[serde(default)]
    pub epoch: Option<String>,
    pub active_id: Option<String>,
    #[serde(default)]
    pub editor_groups: Option<super::editor_groups::EditorGroups>,
    #[serde(default)]
    pub comparison: Option<super::comparison_recovery::ComparisonUpdate>,
    pub items: Vec<SessionItemRequest>,
    #[serde(default)]
    pub view: Option<serde_json::Value>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoredDocument {
    id: String,
    name: String,
    path: Option<String>,
    text: String,
    saved_text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    draft: Option<super::drafts::DraftRef>,
    stream_bytes: Option<u64>,
    streamed: bool,
    restore_dirty: bool,
    read_only_in_editor: bool,
    encoding: String,
    eol: Option<String>,
    bom: bool,
    version: Option<String>,
    pinned: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreResult {
    documents: Vec<RestoredDocument>,
    view: Option<serde_json::Value>,
    active_id: Option<String>,
    warning: Option<String>,
    epoch: String,
    editor_groups: Option<super::editor_groups::EditorGroups>,
    comparison: Option<super::comparison_recovery::ComparisonView>,
}

impl RestoredDocument {
    fn file(id: &str, record: &FileRecord, pinned: bool, recovered: RecoveredText) -> Self {
        let file = DocumentFile::from_record(id.to_owned(), record, recovered.text);
        Self {
            id: file.id,
            name: file.name,
            path: Some(file.path),
            text: file.text,
            saved_text: recovered.saved_text,
            draft: None,
            stream_bytes: file.stream_bytes,
            streamed: file.stream_bytes.is_some(),
            restore_dirty: false,
            read_only_in_editor: file.read_only_in_editor,
            encoding: file.encoding,
            eol: recovered.eol,
            bom: file.bom,
            version: Some(file.version),
            pinned,
        }
    }

    fn draft(
        id: &str,
        name: &str,
        pinned: bool,
        contents: Contents,
        record: Option<&FileRecord>,
    ) -> Self {
        let text = contents.text.unwrap_or_default();
        let saved_text = record
            .filter(|r| r.stream.is_none() && contents.draft.is_none())
            .map(|r| r.saved_text.to_string());
        Self {
            id: id.to_owned(),
            name: name.to_owned(),
            pinned,
            text,
            saved_text,
            draft: contents.draft,
            stream_bytes: None,
            streamed: contents.streamed,
            restore_dirty: true,
            read_only_in_editor: false,
            encoding: contents.encoding,
            eol: Some(contents.eol),
            path: record.map(|r| r.path.to_string_lossy().into_owned()),
            version: record.map(|r| r.version.clone()),
            bom: record.is_some_and(|r| r.bom),
        }
    }
}

fn live_request(result: &RestoreResult) -> SessionRequest {
    SessionRequest {
        epoch: Some(result.epoch.clone()),
        active_id: result.active_id.clone(),
        view: result.view.clone(),
        editor_groups: result.editor_groups.clone(),
        comparison: Some(super::comparison_recovery::ComparisonUpdate {
            value: result.comparison.clone(),
        }),
        items: result
            .documents
            .iter()
            .map(|document| {
                if document.restore_dirty {
                    SessionItemRequest::Draft {
                        id: document.id.clone(),
                        name: document.name.clone(),
                        pinned: document.pinned,
                        version: document.version.clone(),
                        revision: Some(0),
                        contents: Contents {
                            streamed: document.streamed,
                            text: document.draft.is_none().then(|| document.text.clone()),
                            draft: document.draft.clone(),
                            encoding: document.encoding.clone(),
                            eol: document.eol.clone().unwrap_or_else(|| "LF".into()),
                        },
                    }
                } else if document.path.is_some() {
                    SessionItemRequest::File {
                        id: document.id.clone(),
                        name: document.name.clone(),
                        pinned: document.pinned,
                        draft: None,
                    }
                } else {
                    SessionItemRequest::Untitled {
                        id: document.id.clone(),
                        name: document.name.clone(),
                        text: document.text.clone(),
                        saved_text: document
                            .saved_text
                            .clone()
                            .unwrap_or_else(|| document.text.clone()),
                        encoding: document.encoding.clone(),
                        eol: document.eol.clone().unwrap_or_else(|| "LF".into()),
                        pinned: document.pinned,
                        revision: Some(0),
                    }
                }
            })
            .collect(),
    }
}

fn restore_live(
    state: &FileSessions,
    store: &mut super::session_store::SessionStore,
) -> Result<RestoreResult, FileError> {
    let live = store
        .live
        .as_ref()
        .ok_or_else(|| FileError::new("session", "live session unavailable"))?;
    let records = state
        .0
        .lock()
        .map_err(|_| FileError::new("state", "file state unavailable"))?;
    let mut documents = vec![];
    for item in &live.items {
        let document = match item {
            SessionItemRequest::File { id, pinned, .. } => {
                let Some(record) = records.get(id) else {
                    continue;
                };
                RestoredDocument::file(
                    id,
                    record,
                    *pinned,
                    store.file_drafts.recover(id, record, None),
                )
            }
            SessionItemRequest::Draft {
                id,
                name,
                pinned,
                version,
                contents,
                revision,
            } => {
                let record = records.get(id);
                if let Some(record) = record.filter(|record| {
                    !store.file_drafts.is_current(
                        id,
                        record,
                        version.as_deref(),
                        revision.unwrap_or(0),
                        live.epoch.as_deref().unwrap_or_default(),
                    )
                }) {
                    RestoredDocument::file(
                        id,
                        record,
                        *pinned,
                        store.file_drafts.recover(id, record, None),
                    )
                } else {
                    RestoredDocument::draft(id, name, *pinned, contents.clone(), record)
                }
            }
            SessionItemRequest::Untitled {
                id,
                name,
                text,
                saved_text,
                encoding,
                eol,
                pinned,
                revision,
            } => {
                if let Some(record) = records.get(id) {
                    let recovered = store.file_drafts.recover(
                        id,
                        record,
                        Some(DraftView {
                            text,
                            version: None,
                            eol,
                            revision: revision.unwrap_or(0),
                            epoch: live.epoch.as_deref().unwrap_or_default(),
                        }),
                    );
                    documents.push(RestoredDocument::file(id, record, *pinned, recovered));
                    continue;
                }
                RestoredDocument {
                    id: id.clone(),
                    name: name.clone(),
                    path: None,
                    text: text.clone(),
                    saved_text: Some(saved_text.clone()),
                    draft: None,
                    stream_bytes: None,
                    streamed: false,
                    restore_dirty: false,
                    encoding: encoding.clone(),
                    eol: Some(eol.clone()),
                    bom: false,
                    version: None,
                    pinned: *pinned,
                    read_only_in_editor: false,
                }
            }
        };
        documents.push(document);
    }
    let active_id = live
        .active_id
        .as_ref()
        .filter(|id| documents.iter().any(|document| &document.id == *id))
        .cloned()
        .or_else(|| documents.first().map(|document| document.id.clone()));
    let mut editor_groups = live.editor_groups.clone();
    if let Some(groups) = editor_groups.as_mut() {
        groups.retain(|id| documents.iter().any(|document| document.id == id));
    }
    store.epoch = uuid::Uuid::new_v4().to_string();
    let comparison = live
        .comparison
        .as_ref()
        .and_then(|update| update.value.as_ref())
        .filter(|view| {
            view.validate(|id| documents.iter().any(|document| document.id == id))
                .is_ok()
        })
        .cloned();
    Ok(RestoreResult {
        documents,
        view: live.view.clone(),
        active_id,
        warning: store.warning.clone(),
        epoch: store.epoch.clone(),
        editor_groups,
        comparison,
    })
}

#[cfg(test)]
pub(super) fn capture(
    state: &FileSessions,
    request: SessionRequest,
) -> Result<StoredSession, FileError> {
    capture_ref(state, &request, &LiveFileDrafts::default())
}

fn capture_ref(
    state: &FileSessions,
    request: &SessionRequest,
    live: &LiveFileDrafts,
) -> Result<StoredSession, FileError> {
    if request.items.len() > MAX_OPEN_DOCUMENTS {
        return Err(FileError::new("tabLimit", "session"));
    }
    let records = state
        .0
        .lock()
        .map_err(|_| FileError::new("state", "file state unavailable"))?;
    let mut ids = HashSet::new();
    let mut items = vec![];
    let mut tab_ids = vec![];
    let mut selected = 0;
    for (index, item) in request.items.iter().enumerate() {
        let (id, stored) = match item {
            SessionItemRequest::File {
                id,
                name,
                pinned,
                draft,
            } => {
                let record = records
                    .get(id)
                    .ok_or_else(|| FileError::new("missingDocument", id))?;
                let latest = draft
                    .as_ref()
                    .map(|update| (update, request.epoch.as_deref().unwrap_or_default()))
                    .or_else(|| {
                        live.drafts
                            .get(id)
                            .map(|cached| (&cached.update, cached.epoch.as_str()))
                    });
                let stored = match latest {
                    Some((
                        DraftUpdate::Text {
                            text,
                            version,
                            eol,
                            revision,
                        },
                        epoch,
                    )) if live.is_current(id, record, Some(version), *revision, epoch) => {
                        StoredTab::Draft {
                            path: Some(record.path.clone()),
                            name: name.clone(),
                            pinned: *pinned,
                            version: Some(record.version.clone()),
                            bom: record.bom,
                            contents: Contents {
                                text: Some(text.clone()),
                                draft: None,
                                streamed: false,
                                encoding: record.encoding.clone(),
                                eol: eol.clone(),
                            },
                        }
                    }
                    _ => StoredTab::File {
                        path: record.path.clone(),
                        name: name.clone(),
                        pinned: *pinned,
                    },
                };
                (id, stored)
            }
            SessionItemRequest::Draft {
                id,
                name,
                pinned,
                version,
                contents,
                revision,
            } => {
                let record = records.get(id);
                if record.is_none() && version.is_some() {
                    return Err(FileError::new("missingDocument", id));
                }
                if record.is_some_and(|record| {
                    !live.is_current(
                        id,
                        record,
                        version.as_deref(),
                        revision.unwrap_or(0),
                        request.epoch.as_deref().unwrap_or_default(),
                    )
                }) {
                    return Err(FileError::new("documentChanged", "draft baseline changed"));
                }
                (
                    id,
                    StoredTab::Draft {
                        path: record.map(|r| r.path.clone()),
                        name: name.clone(),
                        pinned: *pinned,
                        version: record.map(|r| r.version.clone()),
                        bom: record.is_some_and(|r| r.bom),
                        contents: contents.clone(),
                    },
                )
            }
            SessionItemRequest::Untitled {
                id,
                name,
                text,
                saved_text,
                encoding,
                eol,
                pinned,
                ..
            } => {
                if records.contains_key(id) {
                    return Err(FileError::new(
                        "session",
                        "file cannot be recorded as a draft",
                    ));
                }
                (
                    id,
                    StoredTab::Untitled {
                        name: name.clone(),
                        text: text.clone(),
                        saved_text: saved_text.clone(),
                        encoding: encoding.clone(),
                        eol: eol.clone(),
                        pinned: *pinned,
                    },
                )
            }
        };
        if request.active_id.as_ref() == Some(id) {
            selected = index;
        }
        tab_ids.push(id.clone());
        if !ids.insert(id) {
            return Err(FileError::new("session", "duplicate tab"));
        }
        items.push(stored);
    }
    if let Some(groups) = &request.editor_groups {
        groups.validate(|id| ids.iter().any(|candidate| candidate.as_str() == id))?;
    }
    if let Some(view) = request
        .comparison
        .as_ref()
        .and_then(|update| update.value.as_ref())
    {
        view.validate(|id| ids.iter().any(|candidate| candidate.as_str() == id))?;
    }
    let session = StoredSession {
        version: 1,
        active_index: selected,
        view: persistent_view(request.view.as_ref()),
        tab_ids,
        items,
    };
    session.validate()?;
    Ok(session)
}

pub(super) fn restore(
    state: &FileSessions,
    store: &mut super::session_store::SessionStore,
) -> Result<RestoreResult, FileError> {
    if store.restored {
        return restore_live(state, store);
    }
    let mut records = state
        .0
        .lock()
        .map_err(|_| FileError::new("state", "file state unavailable"))?;
    if !records.is_empty() {
        return Err(FileError::new(
            "session",
            "restore must precede opening documents",
        ));
    }
    let mut result = RestoreResult {
        documents: vec![],
        view: None,
        active_id: None,
        warning: store.warning.clone(),
        epoch: store.epoch.clone(),
        editor_groups: None,
        comparison: None,
    };
    let loaded = store.loaded.take();
    let mut selected = 0;
    if let Some(loaded) = loaded {
        let mut mapping = std::collections::HashMap::new();
        for (index, item) in loaded.items.into_iter().enumerate() {
            let id = uuid::Uuid::new_v4().to_string();
            let restored = match item {
                StoredTab::Draft {
                    path,
                    name,
                    pinned,
                    version,
                    bom,
                    contents,
                } => {
                    // Keep the version the user actually edited. Ordinary Save must
                    // still detect any newer bytes written while the app was closed.
                    let current = path
                        .and_then(|p| storage::read_external_document(&p, None).ok())
                        .filter(|(record, _)| {
                            !super::preview_only::is_preview_only(&record.path)
                                && !records
                                    .values()
                                    .any(|existing| existing.path == record.path)
                        })
                        .filter(|_| version.is_some());
                    let unchanged = current
                        .as_ref()
                        .is_some_and(|(record, _)| Some(&record.version) == version.as_ref());
                    let current = current.map(|(mut record, _)| {
                        record.version = version.clone().unwrap_or_default();
                        record.encoding = contents.encoding.clone();
                        record.bom = bom;
                        record
                    });
                    let mut document =
                        RestoredDocument::draft(&id, &name, pinned, contents, current.as_ref());
                    if !unchanged {
                        document.saved_text = None;
                    }
                    if let Some(record) = current {
                        records.insert(id.clone(), record);
                    }
                    Some(document)
                }
                StoredTab::File { path, pinned, .. } => match storage::read_document(&path, None) {
                    Ok((record, text))
                        if !records
                            .values()
                            .any(|existing| existing.path == record.path) =>
                    {
                        let recovered = RecoveredText {
                            text,
                            saved_text: None,
                            eol: None,
                        };
                        let document = RestoredDocument::file(&id, &record, pinned, recovered);
                        records.insert(id, record);
                        Some(document)
                    }
                    Ok(_) => None,
                    Err(error) => {
                        let warning = format!("{}: {}", path.display(), error.detail);
                        result.warning = Some(match result.warning {
                            Some(previous) => format!("{previous}\n{warning}"),
                            None => warning,
                        });
                        None
                    }
                },
                StoredTab::Untitled {
                    name,
                    text,
                    saved_text,
                    encoding,
                    eol,
                    pinned,
                } => Some(RestoredDocument {
                    id,
                    name,
                    path: None,
                    text,
                    saved_text: Some(saved_text),
                    draft: None,
                    stream_bytes: None,
                    streamed: false,
                    restore_dirty: false,
                    read_only_in_editor: false,
                    encoding,
                    eol: Some(eol),
                    bom: false,
                    version: None,
                    pinned,
                }),
            };
            if let Some(document) = restored {
                if let Some(old) = loaded.tab_ids.get(index) {
                    mapping.insert(old.clone(), document.id.clone());
                }
                if index == loaded.active_index {
                    result.active_id = Some(document.id.clone());
                }
                result.documents.push(document);
            }
        }
        result.view = loaded.view.map(|view| remap_view(view, &mapping));
        selected = loaded
            .active_index
            .min(result.documents.len().saturating_sub(1));
    }
    if result.active_id.is_none() {
        result.active_id = result.documents.get(selected).map(|doc| doc.id.clone());
    }
    store.restored = true;
    store.live = Some(live_request(&result));
    Ok(result)
}

#[tauri::command(async)]
pub fn restore_open_tabs(
    window: WebviewWindow,
    state: State<'_, FileSessions>,
    store: State<'_, OpenTabsSession>,
    drafts: State<'_, Drafts>,
) -> Result<RestoreResult, FileError> {
    check_window(&window)?;
    let mut store = store
        .0
        .lock()
        .map_err(|_| FileError::new("state", "session unavailable"))?;
    if let Some(session) = &store.loaded {
        let keep = draft_tokens(&drafts, session)?;
        drafts.clean_previous(&keep);
        drafts.retain(keep);
    }
    restore(&state, &mut store)
}

#[tauri::command(async)]
pub fn save_open_tabs(
    window: WebviewWindow,
    state: State<'_, FileSessions>,
    store: State<'_, OpenTabsSession>,
    drafts: State<'_, Drafts>,
    request: SessionRequest,
) -> Result<(), FileError> {
    check_window(&window)?;
    let mut store = store
        .0
        .lock()
        .map_err(|_| FileError::new("state", "session unavailable"))?;
    save_session(&state, &mut store, request, Some(&drafts))
}

fn draft_tokens(
    drafts: &Drafts,
    session: &StoredSession,
) -> Result<HashSet<uuid::Uuid>, FileError> {
    session
        .items
        .iter()
        .filter_map(|tab| match tab {
            StoredTab::Draft { contents, .. } => contents.draft.as_ref(),
            _ => None,
        })
        .map(|draft| {
            drafts.verify(draft)?;
            Ok(draft.token)
        })
        .collect()
}

#[cfg(test)]
pub(super) fn save_current_session(
    state: &FileSessions,
    store: &mut super::session_store::SessionStore,
    request: SessionRequest,
) -> Result<(), FileError> {
    save_session(state, store, request, None)
}

fn save_session(
    state: &FileSessions,
    store: &mut super::session_store::SessionStore,
    mut request: SessionRequest,
    drafts: Option<&Drafts>,
) -> Result<(), FileError> {
    if request.epoch.as_deref() != Some(&store.epoch) {
        return Err(FileError::new(
            "documentChanged",
            "session belongs to an earlier renderer",
        ));
    }
    if request.comparison.is_none() {
        request.comparison = store.live.as_ref().and_then(|live| live.comparison.clone());
    }
    let session = capture_ref(state, &request, &store.file_drafts)?;
    for item in &request.items {
        if let SessionItemRequest::File {
            id,
            draft: Some(draft),
            ..
        } = item
        {
            store.file_drafts.validate(id, &store.epoch, draft)?;
        }
    }
    let keep = drafts
        .map(|drafts| draft_tokens(drafts, &session))
        .transpose()?;
    store.save(&session)?;
    if let Some((drafts, keep)) = drafts.zip(keep) {
        drafts.retain(keep);
    }

    let ids: HashSet<_> = request
        .items
        .iter()
        .map(|item| match item {
            SessionItemRequest::File { id, .. }
            | SessionItemRequest::Untitled { id, .. }
            | SessionItemRequest::Draft { id, .. } => id.clone(),
        })
        .collect();
    store.file_drafts.drafts.retain(|id, _| ids.contains(id));
    store.file_drafts.saves.retain(|id, _| ids.contains(id));
    for item in &mut request.items {
        if let SessionItemRequest::File { id, draft, .. } = item {
            if let Some(update) = draft.take() {
                store.file_drafts.drafts.insert(
                    id.clone(),
                    super::live_drafts::CachedDraft {
                        epoch: store.epoch.clone(),
                        update,
                    },
                );
            }
        }
    }
    store.live = Some(request);
    Ok(())
}

pub(super) fn forget_live_document(store: &mut super::session_store::SessionStore, id: &str) {
    store.file_drafts.forget(id);
    if let Some(live) = store.live.as_mut() {
        if live
            .comparison
            .as_ref()
            .and_then(|update| update.value.as_ref())
            .is_some_and(|view| view.references(id))
        {
            live.comparison = Some(super::comparison_recovery::ComparisonUpdate { value: None });
        }
        if let Some(groups) = live.editor_groups.as_mut() {
            groups.retain(|entry| entry != id);
        }
        live.items.retain(|item| match item {
            SessionItemRequest::File { id: entry, .. }
            | SessionItemRequest::Untitled { id: entry, .. }
            | SessionItemRequest::Draft { id: entry, .. } => entry != id,
        });
        if live.active_id.as_deref() == Some(id) {
            live.active_id = None;
        }
    }
}
