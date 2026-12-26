use super::FileError;
use serde::{Deserialize, Serialize};

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum EditorLayout {
    Single,
    Columns,
    Rows,
    Grid,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EditorGroups {
    layout: EditorLayout,
    document_ids: [Option<String>; 3],
    focused_group: usize,
}

impl EditorGroups {
    fn count(&self) -> usize {
        match self.layout {
            EditorLayout::Single => 1,
            EditorLayout::Columns | EditorLayout::Rows => 2,
            EditorLayout::Grid => 4,
        }
    }

    pub fn validate(&self, contains: impl Fn(&str) -> bool) -> Result<(), FileError> {
        let count = self.count();
        if self.focused_group == 0 || self.focused_group > count {
            return Err(FileError::new("session", "invalid editor group focus"));
        }
        for (index, id) in self.document_ids.iter().enumerate() {
            if id
                .as_ref()
                .is_some_and(|id| index + 1 >= count || !contains(id))
            {
                return Err(FileError::new(
                    "session",
                    "editor group references an unavailable tab",
                ));
            }
        }
        if self.focused_group > 1 && self.document_ids[self.focused_group - 2].is_none() {
            return Err(FileError::new("session", "focused editor group is empty"));
        }
        Ok(())
    }

    pub fn retain(&mut self, contains: impl Fn(&str) -> bool) {
        let count = self.count();
        for (index, id) in self.document_ids.iter_mut().enumerate() {
            if index + 1 >= count || id.as_ref().is_some_and(|id| !contains(id)) {
                *id = None;
            }
        }
        if self.focused_group == 0
            || self.focused_group > count
            || self.focused_group > 1 && self.document_ids[self.focused_group - 2].is_none()
        {
            self.focused_group = 1;
        }
    }
}
