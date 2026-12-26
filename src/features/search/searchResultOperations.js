import { t } from '../../i18n/zh-Hans.js';
import { exportSearchLines } from './searchResultRow.js';

function completeText(model, rows) {
  const truncated = rows.find(row => row.sourceToken);
  if (!truncated) return rows.map(row => row.lineText).join('\n');
  const result = exportSearchLines(model, truncated.sourceToken, rows.map(row => row.lineNumber));
  if (result.tooLarge) throw { localizationKey: 'app.search.export_too_large' };
  if (result.text === undefined) throw { localizationKey: 'app.search.results_changed' };
  return result.text;
}


export async function copySearchResults({ platform, model, results, match, isCurrent }) {
  if (!results?.matches.length || (match && !results.matches.includes(match)) || !isCurrent()) return false;
  const text = completeText(model, match ? [match] : results.matches);
  try {
    await platform.writeClipboardText({ text, columnBlockLineCount: null });
    return isCurrent();
  } catch (error) {
    if (!isCurrent()) return false;
    if (error?.code === 'clipboardWrite') throw { ...error, code: 'searchClipboardWrite' };
    throw error;
  }
}

export async function extractSearchResults({ session, model, results, isCurrent, onExtracted = () => {} }) {
  if (!results?.matches.length || !isCurrent()) return null;
  const id = await session.createDocument({ id: session.makeId(), name: t('app.search_results_extracted_title'),
    text: completeText(model, results.matches), savedText: '' });
  if (id) onExtracted(id);
  return id;
}
