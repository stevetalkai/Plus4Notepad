import { isSQLEntry } from '../sqlPreview/sqlPreviewSettings.js';
import { structuredPreviewKind } from '../structuredPreview/previewTarget.js';
import { isMarkdownPreviewEntry } from '../markdownPreview/markdownPreviewTarget.js';
import { isHTMLPreviewEntry } from '../htmlPreview/htmlPreviewTarget.js';
import { isImagePreviewEntry } from '../imagePreview/imagePreviewTarget.js';

export function documentPreviewKind(entry) {
  if (entry?.metadata?.unloaded) return null;
  if (isImagePreviewEntry(entry) && !entry.metadata.streamed) return 'image';
  if (isSQLEntry(entry) || (entry?.buffer && !entry.buffer.isDisposed?.() && /\.sql$/iu.test(entry.metadata?.name))) return 'sql';
  if (/\.[ct]sv$/iu.test(entry?.metadata?.name) && entry?.buffer && !entry.buffer.isDisposed?.()) return 'csv';
  if (entry?.metadata?.streamed) return null;
  if (entry?.buffer?.performanceLarge) return null;
  return structuredPreviewKind(entry) ?? (isMarkdownPreviewEntry(entry) ? 'markdown' : isHTMLPreviewEntry(entry) ? 'html' : null);
}

export function primaryPreviewEntry(session, id = session.activeId) {
  if (session.disposed || session.restoring) return null;
  const entry = session.entries.get(id);
  return documentPreviewKind(entry) ? entry : null;
}
