import { EDITOR_ROLES } from '../split/editorGroups.js';
import { markdownModelVersion } from '../markdownPreview/markdownPreviewTarget.js';
import { selectionSignature } from '../markdownEditing/markdownEditingContext.js';

const language = model => model.requestedLanguage ?? model.getLanguageId?.();
export const plainTextImageTarget = target => language(target?.model) === 'plaintext';

function sourceRole(split, editor) {
  if (!editor) return undefined;
  return (split.visibleRoles?.() ?? EDITOR_ROLES).find(role => split.reference?.(role)?.current === editor
    || split[`${role}Editor`]?.current === editor);
}

export function captureImageTarget(session, split, { editor, allowPlainText = false } = {}) {
  const resolved = split.resolveTarget?.();
  editor ??= resolved?.editor ?? split.primaryEditor.current;
  if (!editor) return null;
  const role = sourceRole(split, editor);
  const documentId = role === 'primary' ? session.activeId : split.documentId?.(role) ?? split[`${role}Id`];
  const entry = session.entries.get(documentId), model = entry?.buffer;
  if (!role || session.disposed || session.restoring || !model || model.isDisposed?.() || entry.metadata.readOnlyInEditor
    || editor.getModel?.() !== model || !['markdown', 'mdx', ...(allowPlainText ? ['plaintext'] : [])].includes(language(model))) return null;
  const range = editor.getSelection?.();
  return { documentId, role, entry, editor, model, version: markdownModelVersion(model), source: model.getValue(),
    path: entry.metadata.path, selectionSignature: selectionSignature(editor), range: range ? { ...range } : null };
}

export function imageTargetCurrent(target, session, split, { allowPlainText = false, checkPath = true } = {}) {
  if (!target || session.disposed || session.restoring || session.entries.get(target.documentId) !== target.entry
    || target.entry.metadata.readOnlyInEditor || target.model.isDisposed?.() || target.entry.buffer !== target.model
    || target.editor.getModel?.() !== target.model || markdownModelVersion(target.model) !== target.version
    || checkPath && target.entry.metadata.path !== target.path) return false;
  const role = sourceRole(split, target.editor);
  const id = role === 'primary' ? session.activeId : split.documentId?.(role) ?? split[`${role}Id`];
  return !!role && id === target.documentId && (!target.role || target.role === role)
    && ['markdown', 'mdx', ...(allowPlainText ? ['plaintext'] : [])].includes(language(target.model));
}
