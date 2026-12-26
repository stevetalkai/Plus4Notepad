import { documentText } from './formatOperations.js';

export function liveDraftKey(entry) {
  const m = entry.metadata;
  return JSON.stringify([m.revision, m.version, m.eol, m.dirty, m.readOnlyInEditor]);
}

export function captureFileDraft(entry, previous) {
  const m = entry.metadata;
  if (!m.version || previous?.buffer === entry.buffer && previous.key === liveDraftKey(entry)) return undefined;
  const common = { version: m.version, revision: m.revision, eol: m.eol };
  return m.dirty && !m.readOnlyInEditor ? { kind: 'text', text: documentText(entry), ...common }
    : { kind: 'saved', ...common };
}

export function captureDraftKeys(session) {
  return new Map([...session.entries.values()].filter(entry => entry.metadata.path)
    .map(entry => [entry.metadata.id, { buffer: entry.buffer, key: liveDraftKey(entry) }]));
}
