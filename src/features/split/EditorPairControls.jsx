import { ArrowLeftRight } from 'lucide-react';
import { t } from '../../i18n/zh-Hans.js';
import { EditorDiffIcon } from './EditorDiffIcon.jsx';

export function EditorPairControls({ pair, sources, busy, onAction }) {
  const row = pair.axis === 'row';
  const label = key => `${t(key)} (${pair.first} ${row ? '↕' : '↔'} ${pair.second})`;
  const run = action => onAction(`editor-pair-${action}`, undefined,
    { first: pair.first, second: pair.second, firstId: sources.firstId, secondId: sources.secondId });
  return <div className={`editor-pair-controls is-${pair.axis}`} style={pair.cell}>
    <div className="editor-pair-actions">
      <button type="button" className="editor-pane-action editor-pane-diff-action" disabled={busy || !sources}
        title={label('app.editor_group_compare')} aria-label={label('app.editor_group_compare')}
        onClick={() => run('compare')}><EditorDiffIcon /></button>
      <button type="button" className="editor-pane-action" disabled={busy || !sources}
        title={label('app.editor_group_swap')} aria-label={label('app.editor_group_swap')}
        onClick={() => run('swap')}><ArrowLeftRight size={15} style={row ? { transform: 'rotate(90deg)' } : undefined} /></button>
    </div>
  </div>;
}
