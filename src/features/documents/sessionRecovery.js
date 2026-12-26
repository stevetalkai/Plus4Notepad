import { canDefer, memoryLimit, requiresConfirmation } from './largeFileMemory.js';
import { draftContents, usesDraftFile } from './draftContents.js';
import { documentText } from './formatOperations.js';
import { prepareFile, createDocumentEntry, installDocumentEntry, disposeDocumentEntry } from './documentEntry.js';
import { MAX_TABS } from './DocumentSession.js';
import { captureFileDraft } from './liveDraftCapture.js';
import { comparisonUpdate } from '../comparison/comparisonRecovery.js';
import { EDITOR_ROLES, roleNumber } from '../split/editorGroups.js';

async function releaseUninstalledFiles(session, files) {
  await Promise.allSettled(files.filter((file) => file.path && !session.entries.has(file.id))
    .map((file) => session.platform.releaseDocument(file.id)));
}

async function prepareRestoredEntries(session, files, activeId, visibleIds) {
  const prepared = [];
  try {
    if (files.length > MAX_TABS) throw { code: 'tabLimit' };
    const ids = new Set();
    for (const file of files) {
      if (ids.has(file.id) || session.entries.has(file.id)) throw { code: 'documentChanged' };
      ids.add(file.id);
      if (canDefer(file)) {
        const loaded = prepared.reduce((sum, { metadata }) => sum + (metadata.unloaded ? 0 : metadata.streamBytes ?? 0), 0);
        if ((file.id !== activeId && !visibleIds.has(file.id)) || requiresConfirmation(file.streamBytes, loaded, await memoryLimit(session))) {
          // The placeholder carries the saved version and path but can never be written to disk.
          const entry = createDocumentEntry(session, { ...file, text: '', readOnlyInEditor: true });
          entry.metadata.unloaded = true;
          prepared.push(entry);
          continue;
        }
      }
      prepared.push(createDocumentEntry(session, await prepareFile(session, file)));
    }
    return prepared;
  } catch (error) {
    prepared.forEach(disposeDocumentEntry);
    throw error;
  }
}

export function captureOpenTabs(session, { fileDrafts, comparisonState } = {}) {
  return {
    ...(session.recoveryEpoch ? { epoch: session.recoveryEpoch } : {}),
    ...(session.editorGroups ? { editorGroups: session.editorGroups } : {}),
    ...comparisonUpdate(session, comparisonState),
    activeId: session.activeId,
    ...(session.captureRendererView ? { view: session.captureRendererView() } : {}),
    items: [...session.entries.values()].filter(({ metadata }) => !metadata.welcome).map((entry) => {
      const { metadata } = entry;
      const common = { id: metadata.id, name: metadata.name, pinned: metadata.pinned };
      if (metadata.dirty && !metadata.readOnlyInEditor
        && (usesDraftFile(entry) || metadata.path && (!fileDrafts || !metadata.version) || entry.savedVersion === -1 && !metadata.path)) {
        return { ...common, kind: 'draft', version: metadata.version,
          ...(fileDrafts ? { revision: metadata.revision } : {}), contents: draftContents(session, entry) };
      }
      const draft = metadata.path && fileDrafts ? captureFileDraft(entry, fileDrafts.get(metadata.id)) : undefined;
      return metadata.path ? { ...common, kind: 'file', ...(draft ? { draft } : {}) } : { ...common, kind: 'untitled',
        ...(fileDrafts ? { revision: metadata.revision } : {}),
        text: documentText(entry), savedText: entry.savedText,
        encoding: metadata.encoding, eol: metadata.eol };
    }),
  };
}

export async function restoreOpenTabs(session) {
  const initial = [...session.entries.values()];
  const revisions = initial.map(({ metadata }) => metadata.revision);
  let restoredFiles = [];
  try {
    const result = await session.platform.restoreOpenTabs();
    restoredFiles = result.documents;
    session.rendererViewState = result.view ?? null;
    // A late startup response must never replace edits or newly created tabs.
    if (session.disposed || session.entries.size !== initial.length || initial.some((entry, index) =>
      session.entries.get(entry.metadata.id) !== entry || entry.metadata.revision !== revisions[index])) {
      throw { code: 'documentChanged' };
    }
    if (result.documents.length) {
      const visible = new Set(result.editorGroups?.documentIds ?? Object.values(result.view?.groups ?? {}));
      visible.delete(result.activeId);
      const prepared = await prepareRestoredEntries(session, result.documents, result.activeId, visible);
      if (session.disposed || session.entries.size !== initial.length || initial.some((entry,index) =>
        session.entries.get(entry.metadata.id) !== entry || entry.metadata.revision !== revisions[index])) {
        prepared.forEach(disposeDocumentEntry); throw { code: 'documentChanged' };
      }
      initial.forEach(({ metadata }) => session.remove(metadata.id));
      prepared.forEach((entry) => installDocumentEntry(session, entry));
      if (session.entries.has(result.activeId)) session.activeId = result.activeId;
    }
    session.restoreWarning = result.warning ?? null;
    session.recoveryEpoch = result.epoch ?? null;
    const view = session.rendererViewState;
    session.pendingEditorGroups = result.editorGroups ?? (view?.layout ? {
      layout: view.layout,
      documentIds: EDITOR_ROLES.slice(1).map(role => view.groups?.[role] ?? null),
      focusedGroup: roleNumber(view.focusedRole),
    } : null);
    session.pendingComparison = result.comparison ?? null;
    session.recoveryReady = true;
  } catch (error) {
    await releaseUninstalledFiles(session, restoredFiles);
    session.restoreWarning = error?.detail ?? error?.message ?? error?.code ?? String(error);
    // Do not write an initial blank tab over a session that failed to load.
    session.recoveryReady = false;
  } finally {
    session.restoring = false;
    if (!session.disposed) session.publish();
  }
}

export async function prepareQuit(session, decideBatch, flush = async () => {}) {
  if (session.restoring) return false;
  if (session.entries.get(session.activeId)?.finishEditing?.() === false) return false;
  for (const pending of session.saves.values()) await pending;
  const initial = [...session.entries.values()];
  const revisions = initial.map(entry => entry.metadata.revision);
  const dirty = initial.some(entry => entry.metadata.dirty);
  // Preserve a damaged old session on disk. If recovery is unavailable, keep
  // the explicit save/cancel choice so the user can still close safely.
  if (dirty && !session.recoveryReady) {
    const choice = await decideBatch(initial.filter(entry => entry.metadata.dirty).map(entry => ({ ...entry.metadata })));
    if (choice !== 'save' && choice !== 'discard') return false;
    if (choice === 'save') for (const entry of initial) {
      if (entry.metadata.dirty && (!(await session.save(entry.metadata.id)) || entry.metadata.dirty)) return false;
    }
  }
  await flush();
  if (session.persistenceWarning) throw { code: 'session', detail: session.persistenceWarning };
  return !session.disposed && session.entries.size === initial.length && initial.every((entry, i) =>
    session.entries.get(entry.metadata.id) === entry && entry.metadata.revision === revisions[i]);
}
