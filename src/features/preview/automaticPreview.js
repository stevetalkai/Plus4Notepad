import { documentPreviewKind } from './previewTarget.js';
import { isViewOnlyImageEntry } from '../imagePreview/imagePreviewTarget.js';

export const editableKinds = ['markdown', 'html', 'json', 'yaml', 'csv', 'image', 'sql'];
const prefix = 'automaticDocumentPreview.';
const storage = () => { try { return globalThis.localStorage; } catch { return null; } };
const listeners = new Set();
const local = new Map();
export function readPreviewPreference(key, store = storage()) {
  const fallback = local.get(key) ?? (key !== 'sql');
  try {
    const value = store?.getItem(prefix + key);
    if (value === 'true' || value === 'false') return value === 'true';
  } catch { /* Use this window's most recent selection. */ }
  return fallback;
}

export function writePreviewPreference(key, value, store = storage()) {
  if (key !== 'enabled' && !editableKinds.includes(key)) return;
  try { store?.setItem(prefix + key, String(value)); } catch { store = null; }
  if (!store) local.set(key, value);
  listeners.forEach(refresh => refresh());
}

export function subscribePreviewSettings(refresh) {
  listeners.add(refresh);
  return () => listeners.delete(refresh);
}

export function automaticPreview(entry, store = storage()) {
  if (isViewOnlyImageEntry(entry)) return true;
  const kind = documentPreviewKind(entry);
  if (!kind || entry.metadata.streamed || !readPreviewPreference('enabled', store) || !readPreviewPreference(kind, store)) return false;
  if (kind === 'sql' && (entry.buffer.getValueLength?.() ?? 0) > 524288) return false;
  return !entry.buffer.performanceLarge || kind === 'image';
}
