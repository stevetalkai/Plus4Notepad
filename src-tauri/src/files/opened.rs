use super::{storage, DocumentFile, FileError, FileRecord, FileSessions};
use std::{collections::HashMap, path::PathBuf};

pub(crate) fn register(
    state: &FileSessions,
    record: FileRecord,
    text: String,
) -> Result<DocumentFile, FileError> {
    let mut records = state
        .0
        .lock()
        .map_err(|_| FileError::new("state", "file state unavailable"))?;
    Ok(register_into(&mut records, record, text).0)
}

/// Register one native read or an authorized comparison pair under one lock.
/// New-record ownership lets a wrapping app release only its own handles.
pub(crate) fn register_many(
    state: &FileSessions,
    input: Vec<(FileRecord, String)>,
) -> Result<Vec<(DocumentFile, bool)>, FileError> {
    let mut records = state
        .0
        .lock()
        .map_err(|_| FileError::new("state", "file state unavailable"))?;
    Ok(input
        .into_iter()
        .map(|(record, text)| register_into(&mut records, record, text))
        .collect())
}

fn register_into(
    records: &mut HashMap<String, FileRecord>,
    record: FileRecord,
    text: String,
) -> (DocumentFile, bool) {
    if let Some((id, current)) = records
        .iter()
        .find(|(_, current)| current.path == record.path)
    {
        // Reopening activates the existing model. Accepting a disk reload is separate.
        return (DocumentFile::from_record(id.clone(), current, text), false);
    }
    // Pending open replies also own records. The document session enforces
    // the visible-tab limit after preparing the new model, then releases an
    // eligible old tab (or rejects and releases this new record).
    let id = uuid::Uuid::new_v4().to_string();
    let document = DocumentFile::from_record(id.clone(), &record, text);
    records.insert(id, record);
    (document, true)
}

pub fn register_bytes(
    state: &FileSessions,
    path: PathBuf,
    bytes: &[u8],
) -> Result<DocumentFile, FileError> {
    let (record, text) = storage::document_from_bytes(path, bytes, None)?;
    register(state, record, text)
}
