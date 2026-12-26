import { ComparisonEditor } from './ComparisonEditor.jsx';
import { t } from '../../i18n/zh-Hans.js';

export function DocumentComparisonArea({ comparison, theme, themePackId, mode, clipboardPlatform }) {
  if (!comparison) return null;
  const { originalText, modifiedText, originalName, modifiedName } = comparison;
  return <section className="document-comparison-area" data-mode={mode}
    aria-label={t('app.document_comparison_title', { original: originalName, modified: modifiedName })}>
    <div className="comparison-labels document-comparison-labels">
      <span title={originalName}>{originalName}</span><span title={modifiedName}>{modifiedName}</span>
    </div>
    <ComparisonEditor original={originalText} modified={modifiedText} name={comparison.fileName ?? originalName} theme={theme} themePackId={themePackId} mode={mode}
      originalLabel={originalName} modifiedLabel={modifiedName} clipboardPlatform={clipboardPlatform} />
  </section>;
}
