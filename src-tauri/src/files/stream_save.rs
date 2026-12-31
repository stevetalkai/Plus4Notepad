use super::{
    codec, commands::check_window, history_commands::remember_recent, preview_only,
    recent::RecentFiles, storage, stream, DocumentFile, FileError, FileSessions,
};
use std::{collections::HashMap, fs, io::Write, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
pub struct Writes(Mutex<HashMap<String, Pending>>);
struct Pending {
    temporary: tempfile::NamedTempFile,
    destination: PathBuf,
    expected: Option<String>,
    id: String,
    previous: Option<String>,
    original_path: Option<PathBuf>,
    encoding: String,
    bom: bool,
    size: u64,
    chunks: u64,
    copied: bool,
    recovery: Option<super::live_drafts::RecoveryRevision>,
}
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Begin {
    id: String,
    version: Option<String>,
    encoding: String,
    save_as: bool,
    name: String,
    copy_original: bool,
    #[serde(default)]
    recovery: Option<super::live_drafts::RecoveryRevision>,
}

#[tauri::command(async)]
pub fn begin_stream_save(
    app: AppHandle,
    window: WebviewWindow,
    files: State<'_, FileSessions>,
    writes: State<'_, Writes>,
    session: State<'_, super::session_store::OpenTabsSession>,
    request: Begin,
) -> Result<Option<String>, FileError> {
    check_window(&window)?;
    {
        let session = session
            .0
            .lock()
            .map_err(|_| FileError::new("state", "session unavailable"))?;
        super::live_drafts::validate_write(&session.epoch, request.recovery.as_ref())?;
    }
    if !codec::supported_encoding(&request.encoding) && request.encoding != "ascii" {
        return Err(FileError::new("encoding", &request.encoding));
    }
    let previous = files
        .0
        .lock()
        .map_err(|_| FileError::new("state", "documents unavailable"))?
        .get(&request.id)
        .cloned();
    let original = previous.as_ref().filter(|_| !request.save_as);
    if let Some(record) = original {
        record.require_safe_path()?;
    }
    if previous.as_ref().map(|r| &r.version) != request.version.as_ref() {
        return Err(FileError::new("externalChange", &request.name));
    }
    let path = if let Some(record) = original {
        record.path.clone()
    } else {
        let mut dialog = app
            .dialog()
            .file()
            .set_parent(&window)
            .set_file_name(&request.name);
        if let Some(dir) = previous.as_ref().and_then(|r| r.path.parent()) {
            dialog = dialog.set_directory(dir);
        }
        let Some(path) = dialog.blocking_save_file() else {
            return Ok(None);
        };
        storage::destination(
            &path
                .into_path()
                .map_err(|e| FileError::new("path", e.to_string()))?,
        )?
    };
    let expected = storage::current_version(&path)?;
    if previous
        .as_ref()
        .is_some_and(|r| path == r.path && expected.as_ref() != Some(&r.version))
    {
        return Err(FileError::new("externalChange", path.to_string_lossy()));
    }
    let parent = path
        .parent()
        .ok_or_else(|| FileError::new("path", &request.name))?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent)?;
    if let Ok(meta) = fs::metadata(&path) {
        if meta.permissions().readonly() {
            return Err(FileError::new("readOnly", path.to_string_lossy()));
        }
        temporary.as_file().set_permissions(meta.permissions())?;
    }
    let bom = if let Some(r) = previous.as_ref().filter(|r| r.encoding == request.encoding) {
        r.bom
    } else {
        request.encoding.starts_with("utf-16")
    };
    let copied = request.copy_original;
    let source = previous
        .as_ref()
        .filter(|r| r.encoding == request.encoding)
        .and_then(|r| r.stream.as_ref());
    let size = if copied {
        let source = source.ok_or_else(|| FileError::new("documentChanged", &request.name))?;
        let mut offset = 0;
        while offset < source.bytes {
            let length = (source.bytes - offset).min(4 * 1024 * 1024);
            temporary.write_all(&source.range(offset, length)?)?;
            offset += length;
        }
        offset
    } else {
        let prefix = codec::encode("", &request.encoding, bom)?;
        temporary.write_all(&prefix)?;
        prefix.len() as u64
    };
    let token = uuid::Uuid::new_v4().to_string();
    writes
        .0
        .lock()
        .map_err(|_| FileError::new("state", "save unavailable"))?
        .insert(
            token.clone(),
            Pending {
                temporary,
                destination: path,
                expected,
                id: request.id,
                previous: request.version,
                original_path: previous.map(|r| r.path),
                encoding: request.encoding,
                bom,
                size,
                chunks: 0,
                copied,
                recovery: request.recovery,
            },
        );
    Ok(Some(token))
}
#[tauri::command(async)]
pub fn append_stream_save(
    window: WebviewWindow,
    writes: State<'_, Writes>,
    token: String,
    index: u64,
    text: String,
) -> Result<(), FileError> {
    check_window(&window)?;
    let mut lock = writes
        .0
        .lock()
        .map_err(|_| FileError::new("state", "save unavailable"))?;
    let pending = lock
        .get_mut(&token)
        .ok_or_else(|| FileError::new("documentChanged", "save expired"))?;
    if pending.copied || pending.chunks != index || text.len() > 8 * 1024 * 1024 {
        return Err(FileError::new("state", "invalid save chunk"));
    }
    let bytes = codec::encode(&text, &pending.encoding, false)?;
    if pending.size + bytes.len() as u64 > stream::MAX_BYTES {
        return Err(FileError::new("documentTooLarge", "save exceeds 2 GiB"));
    }
    pending.temporary.write_all(&bytes)?;
    pending.size += bytes.len() as u64;
    pending.chunks += 1;
    Ok(())
}
#[tauri::command(async)]
pub fn finish_stream_save(
    window: WebviewWindow,
    writes: State<'_, Writes>,
    files: State<'_, FileSessions>,
    recent: State<'_, RecentFiles>,
    session: State<'_, super::session_store::OpenTabsSession>,
    token: String,
    chunks: u64,
    commit: bool,
) -> Result<Option<DocumentFile>, FileError> {
    check_window(&window)?;
    let pending = writes
        .0
        .lock()
        .map_err(|_| FileError::new("state", "save unavailable"))?
        .remove(&token)
        .ok_or_else(|| FileError::new("documentChanged", "save expired"))?;
    if !commit {
        return Ok(None);
    }
    if pending.chunks != chunks {
        return Err(FileError::new("state", "missing save chunk"));
    }
    let mut session = session
        .0
        .lock()
        .map_err(|_| FileError::new("state", "session unavailable"))?;
    let recovery = pending.recovery.clone();
    super::live_drafts::validate_write(&session.epoch, recovery.as_ref())?;
    let document = commit_pending(&files, pending)?;
    session.file_drafts.note_saved(&document.id, recovery);
    drop(session);
    remember_recent(&recent, std::path::Path::new(&document.path));
    Ok(Some(document))
}

fn commit_pending(files: &FileSessions, mut pending: Pending) -> Result<DocumentFile, FileError> {
    pending.temporary.flush()?;
    pending.temporary.as_file().sync_all()?;
    // An invalid Save As must fail while the destination still holds its original bytes.
    if preview_only::is_preview_only(&pending.destination) {
        return Err(FileError::new(
            "unsupportedOpenFileType",
            pending.destination.to_string_lossy(),
        ));
    }
    let (mut saved, _) = stream::from_file(
        pending.destination.clone(),
        pending.temporary.reopen()?,
        Some(&pending.encoding),
    )?;
    saved.bom = pending.bom;
    let mut records = files
        .0
        .lock()
        .map_err(|_| FileError::new("state", "documents unavailable"))?;
    let record = records.get(&pending.id);
    if record.map(|r| &r.version) != pending.previous.as_ref()
        || record.map(|r| &r.path) != pending.original_path.as_ref()
        || record.is_some_and(|r| r.path_uncertain && r.path == pending.destination)
    {
        return Err(FileError::new("documentChanged", &pending.id));
    }
    if records
        .iter()
        .any(|(id, r)| id != &pending.id && r.path == pending.destination)
    {
        return Err(FileError::new(
            "alreadyOpen",
            pending.destination.to_string_lossy(),
        ));
    }
    if storage::current_version(&pending.destination)? != pending.expected {
        return Err(FileError::new(
            "externalChange",
            pending.destination.to_string_lossy(),
        ));
    }
    // No-clobber handles a newly occupied destination even after the last version check.
    let file = if pending.expected.is_none() {
        pending
            .temporary
            .persist_noclobber(&pending.destination)
            .map_err(|e| FileError::from(e.error))?
    } else {
        replace_stream(pending.temporary, &pending.destination)?
    };
    if saved.stream.is_some() {
        // Renaming the temporary file changes its metadata on Unix.
        let source = stream::Source::new(file)?;
        saved.version = source.version.clone();
        saved.stream = Some(source);
    }
    let document = DocumentFile::from_record(pending.id.clone(), &saved, String::new());
    records.insert(pending.id, saved);
    Ok(document)
}

fn replace_stream(
    temporary: tempfile::NamedTempFile,
    destination: &std::path::Path,
) -> Result<fs::File, FileError> {
    #[cfg(windows)]
    {
        // The current stream still holds the original file open. tempfile's
        // MoveFileExW rejects that case. std supports replacing a shared target
        // without closing old readers or deleting the destination first.
        // keep clears FILE_ATTRIBUTE_TEMPORARY. Retain cleanup on rename failure.
        let (file, path) = temporary.keep().map_err(|e| FileError::from(e.error))?;
        let mut path = tempfile::TempPath::try_from_path(path)?;
        fs::rename(&path, destination)?;
        path.disable_cleanup(true);
        Ok(file)
    }
    #[cfg(not(windows))]
    temporary
        .persist(destination)
        .map_err(|e| FileError::from(e.error))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;
    fn pending(
        dir: &Path,
        path: PathBuf,
        expected: Option<String>,
        id: &str,
        bytes: &[u8],
    ) -> Pending {
        let mut temporary = tempfile::NamedTempFile::new_in(dir).unwrap();
        temporary.write_all(bytes).unwrap();
        Pending {
            temporary,
            destination: path,
            expected,
            id: id.into(),
            previous: None,
            original_path: None,
            encoding: "utf-8".into(),
            bom: false,
            size: bytes.len() as u64,
            chunks: 1,
            copied: false,
            recovery: None,
        }
    }
    #[test]
    fn committed_bytes_and_registered_version_match_when_an_edited_log_becomes_small() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("short.log");
        let files = FileSessions::default();
        let text = "ERROR 中文😀\r\n";
        let document = commit_pending(
            &files,
            pending(dir.path(), path.clone(), None, "id", text.as_bytes()),
        )
        .unwrap();
        assert_eq!(fs::read(&path).unwrap(), text.as_bytes());
        assert_eq!(document.stream_bytes, None);
        assert_eq!(
            storage::current_version(&path).unwrap(),
            Some(document.version)
        );
        assert_eq!(&*files.0.lock().unwrap()["id"].saved_text, text);
    }
    #[test]
    fn save_as_to_an_unsupported_type_preserves_the_destination() {
        let dir = tempfile::tempdir().unwrap();
        let files = FileSessions::default();
        for name in ["archive.zip", "image.png"] {
            let path = dir.path().join(name);
            fs::write(&path, b"original").unwrap();
            let write = pending(
                dir.path(),
                path.clone(),
                storage::current_version(&path).unwrap(),
                "id",
                b"edited",
            );
            assert_eq!(
                commit_pending(&files, write).err().unwrap().code,
                "unsupportedOpenFileType"
            );
            assert_eq!(fs::read(path).unwrap(), b"original");
        }
        assert!(files.0.lock().unwrap().is_empty());
    }
    #[cfg(windows)]
    #[test]
    fn exclusive_lock_keeps_original_and_cleans_up_failed_stream_write() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("locked.csv");
        fs::write(&path, b"original").unwrap();
        let lock = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(&path)
            .unwrap();
        let mut temp = tempfile::NamedTempFile::new_in(dir.path()).unwrap();
        let temp_path = temp.path().to_owned();
        temp.write_all(b"edited").unwrap();
        assert!(replace_stream(temp, &path).is_err());
        assert!(!temp_path.exists());
        drop(lock);
        assert_eq!(fs::read(path).unwrap(), b"original");
    }

    #[test]
    fn overwrite_open_stream_twice_preserves_old_reader_and_new_version() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("open.log");
        let files = FileSessions::default();
        let original = fs::File::create(&path).unwrap();
        original.set_len(16 * 1024 * 1024).unwrap();
        drop(original);
        let (record, _) =
            stream::from_file(path.clone(), fs::File::open(&path).unwrap(), Some("utf-8")).unwrap();
        let reader = record.stream.clone().unwrap();
        files.0.lock().unwrap().insert("id".into(), record);
        for prefix in [b"first", b"again"] {
            let version = storage::current_version(&path).unwrap();
            let mut write = pending(dir.path(), path.clone(), version.clone(), "id", prefix);
            write.previous = version;
            write.original_path = Some(path.clone());
            write.size = reader.bytes;
            write.temporary.as_file().set_len(write.size).unwrap();
            let document = commit_pending(&files, write).unwrap();
            assert_eq!(
                storage::current_version(&path).unwrap(),
                Some(document.version)
            );
            let current = files.0.lock().unwrap()["id"].stream.clone().unwrap();
            assert_eq!(current.range(0, 5).unwrap(), prefix);
            #[cfg(windows)]
            assert_eq!(reader.range(0, 5).unwrap(), [0; 5]);
        }
    }
    #[test]
    fn saved_stream_reads_the_committed_file_with_its_final_version() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("trace.log");
        let files = FileSessions::default();
        let mut write = pending(dir.path(), path.clone(), None, "id", b"INFO");
        write.size = 16 * 1024 * 1024;
        write.temporary.as_file().set_len(write.size).unwrap();
        let document = commit_pending(&files, write).unwrap();
        assert_eq!(document.stream_bytes, Some(16 * 1024 * 1024));
        assert_eq!(
            storage::current_version(&path).unwrap(),
            Some(document.version)
        );
        assert_eq!(
            files.0.lock().unwrap()["id"]
                .stream
                .as_ref()
                .unwrap()
                .range(0, 4)
                .unwrap(),
            b"INFO"
        );
    }
    #[test]
    fn save_as_cannot_replace_a_new_or_changed_destination() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("new.txt");
        let files = FileSessions::default();
        let write = pending(dir.path(), path.clone(), None, "id", b"mine");
        fs::write(&path, b"theirs").unwrap();
        assert_eq!(
            commit_pending(&files, write).err().unwrap().code,
            "externalChange"
        );
        let write = pending(
            dir.path(),
            path.clone(),
            storage::current_version(&path).unwrap(),
            "id",
            b"mine",
        );
        fs::write(&path, b"newer").unwrap();
        assert_eq!(
            commit_pending(&files, write).err().unwrap().code,
            "externalChange"
        );
        assert_eq!(fs::read(&path).unwrap(), b"newer");
        assert!(files.0.lock().unwrap().is_empty());
    }
}
