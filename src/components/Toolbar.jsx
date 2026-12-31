import { t } from '../i18n/zh-Hans.js';
import { Fragment } from 'react';
import { ToolbarLayout } from '../features/toolbar/ToolbarLayout.jsx';
import { RecentFilesMenu } from './RecentFiles.jsx';
import { CompareMenu } from './CompareMenu.jsx';
import { TOOLBAR_GROUPS } from '../features/toolbar/toolbarItems.js';
import { ToolbarItemIcon } from '../features/toolbar/ToolbarItemIcon.jsx';
import { DisplayModeMenu } from '../features/focus/DisplayModeMenu.jsx';
import { SnippetMenu } from '../features/snippets/SnippetMenu.jsx';
import { ScriptListPopover } from '../features/scripts/ScriptListPopover.jsx';
import { ScriptPinnedToolbar } from '../features/scripts/ScriptPinnedToolbar.jsx';
import { AIToolbarMenu } from '../features/ai/AIToolbarMenu.jsx';
import { toolbarItemVisible } from '../features/toolbar/toolbarVisibility.js';
import { CompactToolbarToggle } from '../features/toolbar/CompactToolbarToggle.jsx';
import { EditorLayoutMenu } from '../features/split/EditorLayoutMenu.jsx';

export function Toolbar({ onAction, busy, scriptBusy = busy, active, primaryActive = active, documents = [], comparison, comparisonMode, appearance, updateAppearance, recent, recentWarning, focusMode = 'normal', snippets, snippetTarget, scripts, previewAvailable = false, previewEnabled = false, ai = null, editorLayout = 'single' }) {
  const pinned = scripts?.pinnedPlugins ?? [];
  const visibleGroups = TOOLBAR_GROUPS.map(group => ({
    items: group.filter(({ id }) => toolbarItemVisible(appearance, id)
      || id === 'compare' && !!comparison || id === 'scripts' && scripts?.panel?.open),
    pinned: group.some(({ id }) => id === 'scripts') && pinned.length > 0,
  })).filter(group => group.items.length || group.pinned);
  const selected = { sidebar: appearance.sidebar, minimap: appearance.minimap, 'column-selection': appearance.columnSelection, preview: previewEnabled };
  return <ToolbarLayout label={t('app.main_toolbar')}>
    {visibleGroups.map((group, index) => <Fragment key={index}>
      {index > 0 && <span className="toolbar-separator" aria-hidden="true" />}
      {group.items.map(({ id, key, iconKey, color = 'file' }) => {
        if (id === 'mode') return <DisplayModeMenu key={id} mode={focusMode} busy={busy}
          onSelect={mode => onAction(`${mode}-mode`)} />;
        if (id === 'editor-layout') return <EditorLayoutMenu key={id} layout={editorLayout} disabled={busy} onAction={onAction} />;
        if (id === 'ai') return <AIToolbarMenu key={id} controller={ai?.controller} onAction={onAction} disabled={busy || !primaryActive} />;
        if (id === 'compare') return <CompareMenu key={id} active={primaryActive} documents={documents} onAction={onAction}
          busy={busy} comparison={comparison} mode={comparisonMode} />;
        if (id === 'snippets') return <SnippetMenu key={id} store={snippets} target={snippetTarget}
          disabled={busy || !!comparison || !active || !!active.saving || active.readOnlyInEditor}
          iconPackId={appearance.iconPackId} onManage={() => onAction('snippets-settings')}
          onInsert={(snippet, capturedTarget) => onAction('insert-snippet', capturedTarget?.documentId,
            { capturedTarget, content: snippet.content })} />;
        if (id === 'script-list') return <ScriptListPopover key={id} state={scripts?.list} actions={scripts?.actions}
          disabled={scriptBusy || !!comparison || !!scripts?.snapshot?.preview || !!scripts?.saveCopy?.open} canRunDocument={!!primaryActive}
          iconPackId={appearance.iconPackId} />;
        const label = t(`app.${key}`);
        const disabled = (id === 'scripts' ? scriptBusy : busy) || (comparison && ['find', 'bookmarks', 'goto-symbol', 'scripts', 'prompter'].includes(id)) || (['bookmarks', 'goto-symbol'].includes(id) && !active)
          || (id === 'scripts' && (!!scripts?.snapshot?.preview))
          || (id === 'preview' && (!previewAvailable || !!comparison))
          || (['save', 'save-as'].includes(id) && (!active || active.saving))
          || (id === 'history' && (!primaryActive?.path || primaryActive.saving));
        const button = <button className={`toolbar-button color-${color} ${selected[id] ? 'is-active' : ''}`} data-command={id}
          disabled={disabled} onClick={() => onAction(id)}
          title={label}
          aria-label={label} aria-pressed={id in selected ? selected[id] : undefined}>
          <ToolbarItemIcon iconKey={iconKey} size={22} symbolSize={14} /><span>{label}</span>
        </button>;
        return id === 'open' ? <span className="toolbar-open-file" key={id}>{button}
          <RecentFilesMenu recent={recent} warning={recentWarning} onAction={onAction} busy={busy} /></span>
          : <Fragment key={id}>{button}</Fragment>;
      })}
      {group.pinned && <ScriptPinnedToolbar plugins={pinned}
        selectedId={scripts?.library?.selectedId} iconPackId={appearance.iconPackId}
        disabled={scriptBusy || !!comparison || !primaryActive || !scripts?.library?.ready || !!scripts?.snapshot?.busy}
        onRun={scripts?.actions?.requestPinnedRun} />}
    </Fragment>)}
    <CompactToolbarToggle appearance={appearance} update={updateAppearance} ready={!!active} disabled={busy} />
  </ToolbarLayout>;
}
