import { loadingPreview } from '../editor/streamed/loadingPreview.js';
import { detectLineEnding } from './lineEndings.js';

export async function prepareFile(session, file) {
  if (file.streamBytes == null && !file.draft) return file;
  const { loadBuffer } = await import('../editor/streamed/loadBuffer.js');
  const preview = file.draft ? null : loadingPreview(session).begin(file.name);
  try {
    return await loadBuffer(file, session.platform, preview);
  } finally {
    preview?.finish();
  }
}

// Prepare a complete model before publishing it or releasing an existing tab.
export function createDocumentEntry(session, file) {
  const savedText = file.savedText ?? (file.restoreDirty ? '' : file.text);
  const restoreDirty = file.restoreDirty === true || file.text !== savedText;
  const detachedDraft = restoreDirty && (file.factory || (file.restoreDirty === true && file.savedText == null));
  const buffer = session.createBuffer(restoreDirty && !detachedDraft ? { ...file, text: savedText } : file);
  let entry;
  try {
    if (file.preferredLanguage !== undefined) buffer.preferredLanguage = file.preferredLanguage;
    const metadata = {
      id: file.id, name: file.name, path: file.path ?? null,
      encoding: file.encoding ?? 'utf-8', revision: 0, dirty: false, saving: false,
      version: file.version ?? null, bom: file.bom ?? false, eol: file.eol ?? buffer.documentEnding ?? detectLineEnding(file.text),
      ...((file.draft ? file.streamed : file.streamBytes != null) ? { streamed: true, streamBytes: file.streamBytes } : {}),
      pinned: file.pinned ?? false, welcome: file.welcome ?? false,
      external: null, readOnly: false, readOnlyInEditor: file.readOnlyInEditor ?? false,
    };
    entry = { buffer, metadata, savedText: file.path ? null : savedText, savedVersion: buffer.getAlternativeVersionId(), endings: new Map() };
    buffer.documentEnding = metadata.eol;
    entry.endings.set(entry.savedVersion, restoreDirty ? detectLineEnding(savedText) : metadata.eol);
    watchDocumentBuffer(session,entry);
    if (detachedDraft) { entry.savedVersion = -1; metadata.dirty = true; }
    else if (restoreDirty) {
      entry.nextLineEnding = metadata.eol;
      if (buffer.replaceUndoable) buffer.replaceUndoable(file.text, metadata.eol);
      else buffer.setValue(file.text);
    }
    return entry;
  } catch (error) {
    entry?.changeListener?.dispose();
    buffer.dispose();
    throw error;
  }
}

export function installDocumentEntry(session, entry, { activate = true } = {}) {
  const { metadata } = entry;
  session.entries.set(metadata.id, entry);
  const untitledNumber = !metadata.path && /^Untitled-(\d+)$/.exec(metadata.name);
  if (untitledNumber) session.untitledCount = Math.max(session.untitledCount, Number(untitledNumber[1]));
  if (activate || !session.entries.has(session.activeId)) session.activeId = metadata.id;
}

export function disposeDocumentEntry(entry) {
  entry.changeListener.dispose();
  entry.buffer.dispose();
}

export function watchDocumentBuffer(session, entry) {
  const { buffer, metadata } = entry;
  entry.changeListener = buffer.onDidChangeContent(() => {
    const version = buffer.getAlternativeVersionId();
    metadata.eol = entry.nextLineEnding ?? entry.endings.get(version) ?? metadata.eol;
    entry.nextLineEnding = null;
    entry.endings.set(version, metadata.eol);
    buffer.documentEnding = metadata.eol;
    metadata.revision += 1;
    metadata.dirty = version !== entry.savedVersion;
    metadata.welcome = false;
    if (session.entries.get(metadata.id) === entry) session.publish();
  });
}
