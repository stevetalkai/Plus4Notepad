import { applyTextTransform, TEXT_TRANSFORMS } from './applyTextTransform.js';
import { TEXT_TRANSFORM_PREFIX, textTransformLabel } from './textTransformCatalog.js';
import { t } from '../../i18n/zh-Hans.js';

// The dispatcher has already checked modal/batch guards and captured the owning pane.
export async function runTextTransformCommand({ id, session, documentId, editor, notify = () => {} }) {
  if (!id.startsWith(TEXT_TRANSFORM_PREFIX)) return false;
  const transform = id.slice(TEXT_TRANSFORM_PREFIX.length), definition = TEXT_TRANSFORMS[transform];
  if (!definition) return true;
  const entry = session.entries.get(documentId), model = editor?.getModel();
  if (session.disposed || session.restoring || !entry || !model || model.isDisposed?.() || model !== entry.buffer) {
    throw { code: 'editorUnavailable' };
  }
  const label = textTransformLabel(transform, t);
  if (definition.kind !== 'copy') {
    if (entry.metadata.readOnlyInEditor || editor.getRawOptions?.().readOnly) {
      notify('app.text_transform.read_only', { transform: label }, 'warning'); return true;
    }
    if (entry.metadata.saving || session.saves?.has(documentId) || session.diskReads?.has(documentId)) {
      throw { code: 'documentBusy' };
    }
  }
  const messages = [];
  const result = applyTextTransform(editor, transform, { postToNative: (type, payload) => messages.push({ type, payload }) });
  if (result === 'applied') {
    session.startEditing(documentId);
    if (editor.getModel() === model && !model.isDisposed?.()) editor.focus?.();
  }
  for (const { type, payload } of messages) {
    if (type === 'writeClipboard') {
      await session.platform.writeClipboardText({ text: payload.text });
      notify('app.copied_to_clipboard', {}, 'success');
    } else {
      const suffix = type === 'textTransformUnchanged' ? 'unchanged'
        : { readOnly: 'read_only', tooLarge: 'too_large' }[payload.reason] ?? 'failed';
      notify(`app.text_transform.${suffix}`, { transform: label }, type === 'textTransformUnchanged' ? 'info' : 'warning');
    }
  }
  return true;
}
