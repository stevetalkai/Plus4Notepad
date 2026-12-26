//! Renderer-reload-only comparison view state. Never written to the disk session.
use super::{FileError, MAX_FILE_BYTES};
use serde::{Deserialize, Serialize};

#[derive(Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ComparisonUpdate {
    pub value: Option<ComparisonView>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ComparisonView {
    original: Side,
    modified: Side,
    file_name: String,
    mode: Mode,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
enum Side {
    Document { id: String, name: String },
    Reference { text: String, name: String },
}

#[derive(Clone, Deserialize, Serialize)]
enum Mode {
    #[serde(rename = "side-by-side")]
    SideBySide,
    #[serde(rename = "inline")]
    Inline,
}

impl ComparisonView {
    pub fn validate(&self, known: impl Fn(&str) -> bool) -> Result<(), FileError> {
        if self.file_name.len() > 8192 {
            return Err(invalid());
        }
        for side in [&self.original, &self.modified] {
            match side {
                Side::Document { id, name } if known(id) && name.len() <= 8192 => {}
                Side::Reference { text, name }
                    if text.len() as u64 <= MAX_FILE_BYTES && name.len() <= 8192 => {}
                _ => return Err(invalid()),
            }
        }
        Ok(())
    }
    pub fn references(&self, document_id: &str) -> bool {
        [&self.original, &self.modified]
            .iter()
            .any(|side| matches!(side, Side::Document { id, .. } if id == document_id))
    }
}

fn invalid() -> FileError {
    FileError::new("session", "invalid comparison recovery")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn comparison_only_accepts_registered_document_ids_and_bounded_references() {
        let mut value = json!({"original":{"kind":"document","id":"visible","name":"source"},
            "modified":{"kind":"reference","name":"clipboard","text":"reference"},"fileName":"source.txt","mode":"inline"});
        let view: ComparisonView = serde_json::from_value(value.clone()).unwrap();
        assert!(view.validate(|id| id == "visible").is_ok());
        assert!(view.validate(|_| false).is_err());
        assert!(view.references("visible"));
        value["original"]["path"] = json!("C:/untrusted.txt");
        assert!(serde_json::from_value::<ComparisonView>(value).is_err());
    }
}
