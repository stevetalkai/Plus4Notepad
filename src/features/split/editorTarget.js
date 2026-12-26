import { EDITOR_ROLES, roleDocumentId } from './editorGroups.js';
import { groupCountForLayout } from './splitLayout.js';

export function isEditorTargetValid(session, target) {
  const entry = session.entries.get(target?.documentId);
  const model = target?.editor?.getModel();
  return !session.disposed && !session.restoring && !!entry && !!model
    && !model.isDisposed?.() && model === entry.buffer
    && (!target.model || target.model === model);
}

export function resolveEditorTarget(split, explicitId) {
  const { session, focusedRole } = split;
  const roles = EDITOR_ROLES.slice(0, split.layout ? groupCountForLayout(split.layout) : 2);
  const currentRole = roles.includes(focusedRole) && session.entries.has(roleDocumentId(split, focusedRole)) ? focusedRole : 'primary';
  const documentId = explicitId === undefined
    ? roleDocumentId(split, currentRole)
    : explicitId;
  const model = session.entries.get(documentId)?.buffer ?? null;
  const editors = Object.fromEntries(roles.map(role => [role, split[`${role}Editor`]?.current]));
  const documents = Object.fromEntries(roles.map(role => [role, roleDocumentId(split, role)]));
  const order = [currentRole, ...roles.filter((role) => role !== currentRole)];
  const role = order.find((candidate) => documents[candidate] === documentId && model
    && !model.isDisposed?.() && editors[candidate]?.getModel() === model) ?? null;
  return { documentId, model, role, editor: role ? editors[role] : null };
}
