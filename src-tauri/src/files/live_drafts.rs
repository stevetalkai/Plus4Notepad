use super::{FileError, FileRecord, MAX_FILE_BYTES};
use serde::Deserialize;
use std::collections::HashMap;

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RecoveryRevision {
    pub epoch: String,
    pub revision: u64,
}

#[derive(Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum DraftUpdate {
    Text {
        text: String,
        version: String,
        revision: u64,
        eol: String,
    },
    Saved {
        version: String,
        revision: u64,
        eol: String,
    },
}
impl DraftUpdate {
    pub fn revision(&self) -> u64 {
        match self {
            Self::Text { revision, .. } | Self::Saved { revision, .. } => *revision,
        }
    }
    pub fn validate(&self) -> Result<(), FileError> {
        let (version, eol) = match self {
            Self::Text {
                text, version, eol, ..
            } => {
                if text.len() as u64 > MAX_FILE_BYTES * 4 {
                    return Err(FileError::new("tooLarge", "live draft exceeds limit"));
                }
                (version, eol)
            }
            Self::Saved { version, eol, .. } => (version, eol),
        };
        if version.is_empty()
            || version.len() > 128
            || !matches!(eol.as_str(), "LF" | "CRLF" | "CR")
        {
            return Err(FileError::new("session", "invalid live file draft"));
        }
        Ok(())
    }
}

pub struct CachedDraft {
    pub epoch: String,
    pub update: DraftUpdate,
}
#[derive(Default)]
pub struct LiveFileDrafts {
    pub drafts: HashMap<String, CachedDraft>,
    pub saves: HashMap<String, RecoveryRevision>,
}

pub struct DraftView<'a> {
    pub text: &'a str,
    pub version: Option<&'a str>,
    pub eol: &'a str,
    pub revision: u64,
    pub epoch: &'a str,
}
pub struct RecoveredText {
    pub text: String,
    pub saved_text: Option<String>,
    pub eol: Option<String>,
}

impl LiveFileDrafts {
    pub fn validate(&self, id: &str, epoch: &str, draft: &DraftUpdate) -> Result<(), FileError> {
        draft.validate()?;
        if self.drafts.get(id).is_some_and(|previous| {
            previous.epoch == epoch && previous.update.revision() > draft.revision()
        }) {
            return Err(FileError::new("documentChanged", "stale live file draft"));
        }
        Ok(())
    }
    pub fn note_saved(&mut self, id: &str, revision: Option<RecoveryRevision>) {
        if let Some(revision) = revision {
            self.saves.insert(id.into(), revision);
        } else {
            self.saves.remove(id);
        }
    }
    pub fn forget(&mut self, id: &str) {
        self.drafts.remove(id);
        self.saves.remove(id);
    }
    pub fn is_current(
        &self,
        id: &str,
        record: &FileRecord,
        version: Option<&str>,
        revision: u64,
        epoch: &str,
    ) -> bool {
        let saved = self.saves.get(id).filter(|saved| saved.epoch == epoch);
        !super::preview_only::is_preview_only(&record.path)
            && saved.map_or_else(
                || version == Some(&record.version),
                |saved| revision > saved.revision,
            )
    }

    pub fn recover(
        &self,
        id: &str,
        record: &FileRecord,
        untitled: Option<DraftView<'_>>,
    ) -> RecoveredText {
        let cached = self.drafts.get(id);
        let candidate = untitled.or_else(|| {
            cached.and_then(|cached| match &cached.update {
                DraftUpdate::Text {
                    text,
                    version,
                    eol,
                    revision,
                } => Some(DraftView {
                    text,
                    version: Some(version),
                    eol,
                    revision: *revision,
                    epoch: &cached.epoch,
                }),
                _ => None,
            })
        });
        let latest = candidate.filter(|draft| {
            self.is_current(id, record, draft.version, draft.revision, draft.epoch)
        });
        let text = latest
            .as_ref()
            .map_or(&*record.saved_text, |draft| draft.text);
        let saved_text = (text != &*record.saved_text).then(|| record.saved_text.to_string());
        let eol = latest.map(|draft| draft.eol.to_owned()).or_else(|| {
            cached.and_then(|cached| match &cached.update {
                DraftUpdate::Saved { version, eol, .. } if version == &record.version => {
                    Some(eol.clone())
                }
                _ => None,
            })
        });
        RecoveredText {
            text: text.to_owned(),
            saved_text,
            eol,
        }
    }
}

pub fn validate_write(epoch: &str, recovery: Option<&RecoveryRevision>) -> Result<(), FileError> {
    if recovery.is_some_and(|recovery| recovery.epoch != epoch) {
        return Err(FileError::new(
            "documentChanged",
            "save belongs to an earlier renderer",
        ));
    }
    Ok(())
}
