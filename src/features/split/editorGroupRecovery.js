import { EDITOR_ROLES, roleNumber } from './editorGroups.js';
import { groupCountForLayout, normalizeEditorLayout } from './splitLayout.js';

// These IDs belong to the native process's live session, not a disk restart.
export function normalizeRecoveredGroups(value, session) {
  if (!value || normalizeEditorLayout(value.layout) !== value.layout
    || !Array.isArray(value.documentIds) || value.documentIds.length !== 3) return null;
  const count = groupCountForLayout(value.layout);
  const documentIds = value.documentIds.map((id, index) => {
    const entry = session.entries.get(id);
    return index + 1 < count && entry && !entry.metadata.welcome && !entry.metadata.readOnlyInEditor
      && !entry.buffer.isDisposed?.() ? id : null;
  });
  const group = value.focusedGroup;
  const focusedGroup = Number.isInteger(group) && group > 1 && group <= count && documentIds[group - 2] ? group : 1;
  return { layout: value.layout, documentIds, focusedGroup };
}

export function captureEditorGroups(split) {
  return normalizeRecoveredGroups({ layout: split.layout,
    documentIds: EDITOR_ROLES.slice(1).map(role => split.documentId(role)),
    focusedGroup: roleNumber(split.focusedRole) }, split.session);
}
