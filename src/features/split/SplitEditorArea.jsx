import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MonacoEditor } from '../editor/MonacoEditor.jsx';
import { t } from '../../i18n/zh-Hans.js';
import {
  clampPrimaryEditorWidthRatio, primaryEditorRatioFromHandleClientX, primaryEditorRatioFromHandleClientY,
  readStoredPrimaryEditorWidthRatio, writeStoredPrimaryEditorWidthRatio, PRIMARY_EDITOR_HEIGHT_RATIO_STORAGE_KEY,
  editorGroupGridStyles, groupCountForLayout, editorGroupPairs,
} from './splitLayout.js';
import { EDITOR_ROLES } from './editorGroups.js';
import { installSplitPointerDrag } from './splitPointerDrag.js';
import { EditorPairControls } from './EditorPairControls.jsx';
import '../../styles/splitEditor.css';

function initialRatio(key) {
  try { return readStoredPrimaryEditorWidthRatio(window.localStorage, key); }
  catch { return .5; }
}

function EditorGroupPane({ role, number, visible, style, session, documentId, metadata, split,
  appearance, busy, onAction, onStatistics, annotationStore, onAnnotationMenu, children }) {
  const ready = useCallback((instance, previous) => split.onReady(role, instance, previous), [role, split.onReady]);
  const grouped = split.layout !== 'single';
  return <section className={`split-editor-pane ${role}-editor-pane${split.focusedRole === role ? ' is-focused' : ''}`}
    hidden={!visible} style={style} aria-label={t('app.editor_group_number_placeholder', { number })}>
    {grouped && <header className="editor-pane-header">
      <span className="editor-pane-number" aria-hidden="true">{number}</span>
      <span className="editor-pane-title" title={metadata?.name}>{metadata?.name ?? ''}</span>
      <div className="editor-pane-actions">
        <button type="button" className="editor-pane-action" disabled={busy || number > 1 && !documentId}
          onClick={() => onAction('split-close', undefined, { group: number === 1 ? undefined : number })}
          title={t('app.split_close')} aria-label={t('app.split_close')}><X size={15} strokeWidth={1.6} /></button>
      </div>
    </header>}
    <div className="split-editor-body">
      <MonacoEditor model={session.getBuffer(visible ? documentId : null)} name={metadata?.name ?? ''}
        ending={metadata?.eol} revision={metadata?.revision} theme={appearance.theme} themePackId={appearance.themePackId}
        minimap={appearance.minimap} columnSelection={appearance.columnSelection} editorPreferences={appearance}
        annotationStore={annotationStore} documentId={documentId} onAnnotationMenu={onAnnotationMenu}
        tabSize={appearance.tabSize} wordWrap={appearance.wordWrap} readOnly={!!busy || !!metadata?.readOnlyInEditor}
        focusOnModelChange={false} onReady={ready} onFocus={() => split.onFocus(role)}
        onStatistics={stats => onStatistics?.(role, stats, documentId)}
        onEditorAction={id => onAction(id, documentId, { editorRole: role })} />
      {grouped && !documentId && <div className="editor-group-empty">{t('app.editor_group_empty')}</div>}
      {number === 1 && children}
    </div>
  </section>;
}

export function SplitEditorArea({ session, active, split, appearance, busy, onAction, onStatistics, children, annotationStore, onAnnotationMenu }) {
  const group = useRef(null), stopDrag = useRef(null);
  const [columnRatio, setColumnRatio] = useState(() => initialRatio());
  const [rowRatio, setRowRatio] = useState(() => initialRatio(PRIMARY_EDITOR_HEIGHT_RATIO_STORAGE_KEY));
  const [dragging, setDragging] = useState(null);
  const layout = split.layout ?? (split.secondaryId ? 'columns' : 'single');
  const styles = editorGroupGridStyles(layout, columnRatio, rowRatio);
  const count = groupCountForLayout(layout);
  const changeRatio = (axis, value) => {
    value = clampPrimaryEditorWidthRatio(value);
    (axis === 'row' ? setRowRatio : setColumnRatio)(value);
    try { writeStoredPrimaryEditorWidthRatio(window.localStorage, value,
      axis === 'row' ? PRIMARY_EDITOR_HEIGHT_RATIO_STORAGE_KEY : undefined); } catch { /* Keep this layout. */ }
  };
  useLayoutEffect(() => {
    for (const role of EDITOR_ROLES.slice(0, count)) split[`${role}Editor`]?.current?.layout();
  }, [columnRatio, rowRatio, layout]);
  useEffect(() => () => stopDrag.current?.(), []);
  useEffect(() => { stopDrag.current?.(); }, [layout, busy]);
  const startDrag = (event, axis) => {
    if (busy || count === 1 || event.button !== 0) return;
    event.preventDefault(); event.stopPropagation(); stopDrag.current?.();
    const node = group.current;
    const update = position => changeRatio(axis, (axis === 'row' ? primaryEditorRatioFromHandleClientY
      : primaryEditorRatioFromHandleClientX)(position, node.getBoundingClientRect()));
    setDragging(axis);
    stopDrag.current = installSplitPointerDrag(event, update, () => {
      stopDrag.current = null; setDragging(null);
    }, axis);
  };
  const handle = (axis, style, ratio) => style && <div className={`editor-resize-handle is-${axis}`} key={axis}
    style={style} role="separator" aria-orientation={axis === 'row' ? 'horizontal' : 'vertical'}
    aria-label={t('app.split_resize')} aria-valuemin={25} aria-valuemax={75} aria-valuenow={Math.round(ratio * 100)}
    aria-disabled={!!busy} tabIndex={busy ? -1 : 0} onPointerDown={event => startDrag(event, axis)} onKeyDown={event => {
      if (busy) return;
      const keys = axis === 'row' ? { ArrowUp: ratio - .025, ArrowDown: ratio + .025 } : { ArrowLeft: ratio - .025, ArrowRight: ratio + .025 };
      const value = { ...keys, Home: .25, End: .75 }[event.key];
      if (value !== undefined) { event.preventDefault(); changeRatio(axis, value); }
    }} />;
  return <section ref={group} style={styles.container} data-editor-layout={layout}
    className={`editor-area split-editor-group${dragging ? ` is-editor-resizing is-${dragging}-resizing` : ''}`}>
    {EDITOR_ROLES.filter(role => role === 'primary' || split.createdRoles?.includes(role) || role === 'secondary' && split.created)
      .map(role => {
        const number = EDITOR_ROLES.indexOf(role) + 1;
        const documentId = role === 'primary' ? active?.id ?? session.activeId : split[`${role}Id`];
        const metadata = role === 'primary' ? active : session.entries.get(documentId)?.metadata;
        return <EditorGroupPane key={role} {...{ role, number, session, documentId, metadata, split, appearance, busy,
          onAction, onStatistics, annotationStore, onAnnotationMenu }} visible={number <= count}
          style={number === 1 ? styles.primary : styles.groups[number - 2]}>{children}</EditorGroupPane>;
      })}
    {handle('column', styles.columnHandle, columnRatio)}{handle('row', styles.rowHandle, rowRatio)}
    {editorGroupPairs(layout).map(pair => <EditorPairControls key={`${pair.first}-${pair.second}`} pair={pair}
      sources={split.pair(pair.first, pair.second)} busy={busy} onAction={onAction} />)}
  </section>;
}
