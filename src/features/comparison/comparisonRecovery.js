import { documentText } from '../documents/formatOperations.js';

// Live tab sides need only their registered ID. Read-only references are sent
// once when the view changes, rather than re-reading live models on each edit.
export function captureComparisonRecovery(session, comparison, mode) {
  if (!comparison || comparison.kind === 'workspace') return null;
  const side = prefix => {
    const id = comparison[`${prefix}Id`], name = comparison[`${prefix}Name`] ?? '';
    if (id && session.entries.has(id)) return { kind: 'document', id, name };
    return { kind: 'reference', name, text: comparison[`${prefix}Text`] ?? '' };
  };
  return { original: side('original'), modified: side('modified'),
    fileName: comparison.fileName ?? comparison.originalName ?? '',
    mode: mode === 'inline' ? 'inline' : 'side-by-side' };
}

export function recoverComparison(session, saved) {
  if (!saved || session.disposed || session.restoring) return null;
  const result = { kind: 'recovered', detached: true, fileName: saved.fileName };
  for (const prefix of ['original', 'modified']) {
    const side = saved[prefix];
    if (!side || typeof side.name !== 'string') return null;
    result[`${prefix}Name`] = side.name;
    if (side.kind === 'document') {
      const entry = session.entries.get(side.id);
      if (!entry?.buffer || entry.buffer.isDisposed?.()) return null;
      result[`${prefix}Id`] = side.id;
      result[`${prefix}Text`] = documentText(entry);
    } else if (side.kind === 'reference' && typeof side.text === 'string') {
      result[`${prefix}Id`] = null; result[`${prefix}Text`] = side.text;
    } else return null;
  }
  return { comparison: Object.freeze(result), mode: saved.mode === 'inline' ? 'inline' : 'side-by-side' };
}

export function comparisonUpdate(session, acknowledged) {
  if (session.comparisonVersion == null || session.comparisonRecovery === acknowledged) return {};
  return { comparison: { value: session.comparisonRecovery ?? null } };
}
