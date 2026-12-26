import { EDITOR_ROLES } from '../split/editorGroups.js';

// Start in the focused group; rechecking a captured run keeps its original role.
export function scriptEditorTarget(session, split, role) {
  const state = split.controller?.getSnapshot() ?? split;
  role ??= state.focusedRole ?? 'primary';
  if (!EDITOR_ROLES.includes(role)) return null;
  const documentId = role === 'primary' ? session.activeId : state[`${role}Id`];
  const editor = split[`${role}Editor`]?.current ?? null;
  const model = session.entries.get(documentId)?.buffer ?? null;
  return { documentId, editor, model, role };
}
