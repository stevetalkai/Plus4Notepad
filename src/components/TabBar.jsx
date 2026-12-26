import { useEffect, useRef, useState } from 'react';
import { X, Plus, Pin, Grid2X2 } from 'lucide-react';
import { t } from '../i18n/zh-Hans.js';
import { DocumentIcon } from './DocumentIcon.jsx';
import { TabContextMenu } from './TabContextMenu.jsx';
import { useTabDrag } from '../features/documents/useTabDrag.js';
import '../styles/tabDrag.css';
import { PackIcon } from '../features/icons/PackIcon.jsx';

export function TabBar({ documents, activeId, onActivate, onClose, onNew, onMove, onAction, canReopen, busy, canPreview = () => false, previewActiveId = null, extraMenuItems = () => [] }) {
  const scroll = useRef(null);
  const [context, setContext] = useState(null);
  const drag = useTabDrag(scroll, documents, onMove, busy);
  const contextDocument = documents.find((item) => item.id === context?.id);
  useEffect(() => { if (busy) { setContext(null); drag.stop(); } }, [busy]);
  useEffect(() => {
    const active = [...scroll.current.querySelectorAll('[data-document-id]')].find((element) => element.dataset.documentId === activeId);
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeId]);
  const menu = (event, document, groupsOnly = false) => {
    event.preventDefault();
    if (busy) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setContext({ id: document.id, x: event.clientX || rect.left, y: event.clientY || rect.bottom, groupsOnly });
  };
  return <div className="tab-bar">
    <div className={`tab-scroll${drag.dragging ? ' is-tab-dragging' : ''}`} role="tablist" aria-label={t('app.document_tabs')} ref={scroll}
      onPointerDownCapture={drag.prepareClick} onPointerUp={drag.finish} onPointerCancel={drag.stop}
      onLostPointerCapture={drag.stop} onClickCapture={drag.click}>
      {documents.map((document) => {
        return <div className={`document-tab ${document.id === activeId ? 'is-selected' : ''} ${drag.dragging === document.id ? 'is-dragging' : ''}`} key={document.id} data-document-id={document.id}
          style={drag.dragging === document.id ? { '--tab-drag-offset': `${drag.offset}px` } : undefined}
          onPointerDown={(event) => { if (!busy) drag.start(event, document.id); }}
          onContextMenu={(event) => menu(event, document)} onKeyDown={(event) => {
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) menu(event, document);
          }}>
          <button className="tab-select" role="tab" aria-selected={document.id === activeId}
            disabled={busy} onClick={() => onActivate(document.id)} title={document.path ?? document.name}>
            <DocumentIcon name={document.name} /><span className="tab-name">{document.name}</span>
            {document.dirty && <span className="dirty-dot" aria-label={t('app.modified')} />}
            {document.pinned && <PackIcon iconKey="pin" Fallback={Pin} size={10} className="tab-pin" aria-label={t('app.pinned_tab')} />}
          </button>
          {!document.pinned && <button className="tab-split" disabled={busy || document.readOnlyInEditor}
            onPointerDown={(event) => event.stopPropagation()} onClick={event => menu(event, document, true)}
            title={t('app.open_in_editor_group')} aria-label={`${t('app.open_in_editor_group')} ${document.name}`}><Grid2X2 size={12} /></button>}
          <button className="tab-close" disabled={busy || document.saving || document.pinned} onClick={() => onClose(document.id)}
            aria-label={`${t('app.close_tab')} ${document.name}`}><X size={12} /></button>
        </div>;
      })}
      {drag.insertionX !== null && <div className="tab-drag-indicator" style={{ left: drag.insertionX }} aria-hidden="true" />}
    </div>
    <button className="tab-new" onClick={onNew} disabled={busy} title={t('app.new_tab')} aria-label={t('app.new_tab')}><Plus size={14} /></button>
    {context && contextDocument && <TabContextMenu key={context.id} target={context} document={contextDocument}
      documents={documents} canReopen={canReopen} onAction={onAction} onDismiss={() => setContext(null)}
      groupsOnly={context.groupsOnly} canPreview={canPreview(context.id)} previewActive={context.id === previewActiveId} extraItems={extraMenuItems(context.id)} />}
  </div>;
}
