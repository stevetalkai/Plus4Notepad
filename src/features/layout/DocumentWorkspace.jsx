import { matches as matchesPrompter, preferences as prompterKeys } from '../prompter/keys.js';
import { LoadingPreview } from '../editor/streamed/LoadingPreview.jsx';
import { EditorThemeProvider } from '../themes/EditorThemeContext.jsx';
import { productName } from '../../branding.js';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useAppearance } from './useAppearance.js';
import { useDialogs } from '../dialogs/useDialogs.js';
import { useAppActions } from './useAppActions.js';
import { useExportActions } from '../export/useExportActions.js';
import { useAI, useWritingAssistantOpen } from '../ai/useAI.js';
import { WritingAssistantDialog } from '../ai/WritingAssistantDialog.jsx';
import { AIActivity } from '../ai/AIActivity.jsx';
import { useMacImport } from '../migration/useMacImport.js';
import { MacImportDialog } from '../migration/MacImportDialog.jsx';
import { scriptComputationFileBlocked } from './scriptComputationGuards.js';
import { useSplitEditors } from '../split/useSplitEditors.js';
import { SplitEditorArea } from '../split/SplitEditorArea.jsx';
import { DeferredFileNotice, useLargeFileConfirmation } from '../documents/DeferredFileNotice.jsx';
import { useDocumentPreview } from '../preview/useDocumentPreview.js';
import { documentPreviewKind, primaryPreviewEntry } from '../preview/previewTarget.js';
import { useMarkdownPreview } from '../markdownPreview/useMarkdownPreview.js';
import { MarkdownPreviewArea } from '../markdownPreview/MarkdownPreviewArea.jsx';
import { useMarkdownEditing } from '../markdownEditing/useMarkdownEditing.js';
import { MarkdownEditingControls } from '../markdownEditing/MarkdownEditingControls.jsx';
import { MarkdownEditingDialogs } from '../markdownEditing/MarkdownEditingDialogs.jsx';
import { MarkdownImageDialogs } from '../markdownImages/MarkdownImageDialogs.jsx';
import { useMarkdownImages } from '../markdownImages/useMarkdownImages.js';
import { useSQLTablePreview } from '../sqlPreview/useSQLTablePreview.js';
import { SQLToolsButton } from '../sqlPreview/SQLToolsButton.jsx';
import { isSQLEntry } from '../sqlPreview/sqlPreviewSettings.js';
import { useMarkdownInspection } from '../markdownInspection/useMarkdownInspection.js';
import { MarkdownInspectionDialog } from '../markdownInspection/MarkdownInspectionDialog.jsx';
import { StructuredPreviewArea } from '../structuredPreview/StructuredPreviewArea.jsx';
import { HTMLPreviewArea } from '../htmlPreview/HTMLPreviewArea.jsx';
import { useHTMLPreview } from '../htmlPreview/useHTMLPreview.js';
import { ImagePreviewArea } from '../imagePreview/ImagePreviewArea.jsx';
import { isViewOnlyImageEntry } from '../imagePreview/imagePreviewTarget.js';
import { JSONToolsToolbar } from '../jsonPreview/JSONToolsToolbar.jsx';
import { isJSONPreviewEntry } from '../jsonPreview/jsonPreviewTarget.js';
import { structuredPreviewKind } from '../structuredPreview/previewTarget.js';
import { activateYAMLSupport } from '../editor/yamlLanguageSupport.js';
import { useXMLValidation } from '../xmlValidation/useXMLValidation.js';
import { XMLValidationFeature } from '../xmlValidation/XMLValidationFeature.jsx';
import { isJSONFormattingModel } from '../jsonFormatting/JSONFormatting.js';
import { extensionFileOperation, extensionModal, extensionNotice, extensionProtected, extensionScriptActions,
  useWorkspaceExtensions } from './workspaceExtensions.js';
import { contributions } from '../../extensions.js';
import { useDocumentComparison } from '../comparison/useDocumentComparison.js';
import { useWorkspaceComparison } from '../comparison/useWorkspaceComparison.js';
import { DocumentComparisonArea } from '../comparison/DocumentComparisonArea.jsx';
import { useExternalChanges } from '../documents/useExternalChanges.js';
import { useExternalOpenFiles } from '../externalFiles/useExternalOpenFiles.js';
import { DiskChangeBanner } from '../documents/DiskChangeBanner.jsx';
import { useLargeFileNotice } from '../editor/useLargeFileNotice.js';
import { LargeFileNotice } from '../editor/LargeFileNotice.jsx';
import { Toolbar } from '../../components/Toolbar.jsx';
import { TabBar } from '../../components/TabBar.jsx';
import { WorkspaceSidebar } from '../../components/WorkspaceSidebar.jsx';
import { StatusBar } from '../../components/StatusBar.jsx';
import { Welcome } from '../../components/Welcome.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { desktop, desktopAvailable } from '../../platform/desktop.js';
import { watchWelcomeMemory } from '../../platform/welcomeMemory.js';
import { useDesktopEvents } from '../../platform/useDesktopEvents.js';
import { t } from '../../i18n/zh-Hans.js';
import { useLocale } from '../../i18n/useLocale.js';
import { nativeMenuLabels } from '../../platform/menuLabels.js';
import { useAutoSave } from '../documents/useAutoSave.js';
import { AutoSaveNotice } from '../documents/AutoSaveNotice.jsx';
import { IconPackProvider } from '../icons/IconPackContext.jsx';
import { useFocusModes } from '../focus/useFocusModes.js';
import { useFocusModeEscape } from '../focus/useFocusModeEscape.js';
import { minimalColors } from '../focus/focusPreferences.js';
import { FocusControls } from '../focus/FocusControls.jsx';
import { useSnippets } from '../snippets/useSnippets.js';
import { installSnippetCompletion } from '../snippets/snippetCompletion.js';
import { monaco } from '../editor/runtime.js';
import { useAnnotationControls } from './useAnnotationControls.js';
import { AnnotationOverlays } from './AnnotationOverlays.jsx';
import { useWorkspace } from '../workspace/useWorkspace.js';
import { useWorkspaceFileOperations } from '../workspace/useWorkspaceFileOperations.js';
import { FileNavigationHeader } from '../navigation/FileNavigationHeader.jsx';
import { useEditorSearch } from '../search/useEditorSearch.js';
import { EditorSearchPanel } from '../search/EditorSearchPanel.jsx';
import { EditorSearchResults } from '../search/EditorSearchResults.jsx';
import { useNotifications } from '../notifications/useNotifications.js';
import { NotificationOverlay } from '../notifications/NotificationOverlay.jsx';
import { useFolderSearch } from '../folderSearch/useFolderSearch.js';
import { FolderSearchResultsPanel } from '../folderSearch/FolderSearchResultsPanel.jsx';
import { openFolderSearchDocument } from '../folderSearch/openFolderSearchDocument.js';
import { useFolderReplace } from '../folderReplace/useFolderReplace.js';
import { FolderReplacePreview } from '../folderReplace/FolderReplacePreview.jsx';
import { useBatchHistory } from '../batchHistory/useBatchHistory.js';
import { BatchHistoryDetails } from '../batchHistory/BatchHistoryDetails.jsx';
import { useScripts } from '../scripts/useScripts.js';
import { prepareScriptWorkspaceRun, prepareScriptWorkspaceReport, updateScriptWorkspaceRuntime } from '../scripts/scriptWorkspacePreparation.js';
import { LazyScriptPanel } from '../scripts/LazyScriptPanel.jsx';
import { ScriptReportPanel } from '../scripts/ScriptReportPanel.jsx';
import { ScriptDiffPreview } from '../scripts/ScriptDiffPreview.jsx';
import { ScriptStatusNotice } from '../scripts/ScriptStatusNotice.jsx';
import { ScriptPackageImportDialog } from '../scripts/ScriptPackageImportDialog.jsx';
import { ScriptPinnedRunDialog } from '../scripts/ScriptPinnedRunDialog.jsx';
import { ScriptDemoDialog } from '../scripts/ScriptDemoDialog.jsx';
import { useScriptNativeMenu } from '../scripts/scriptNativeMenu.js';
import { useScriptWindowHost } from '../scriptWindow/useScriptWindowHost.js';
import '../focus/focusEditor.css';
import '../preview/previewTheme.css';
import { workspaceStatusNotice } from './workspaceStatusNotice.js';
import { useStatusMessageHistory } from '../statusHistory/useStatusMessageHistory.js';
import { useRendererViewRecovery } from '../documents/useRendererViewRecovery.js';
import { toolbarIsCompact } from '../toolbar/toolbarVisibility.js';

export function DocumentWorkspace({ session, documents, activeId, active, recent, recentWarning, canReopen, restoring, recoveryWarning, monitorWarning }) {
  const locale = useLocale();
  const { appearance, update, toggle, storageWarning } = useAppearance();
  const shell = useRef(null);
  const focus = useFocusModes();
  const snippets = useSnippets();
  const snippetList = useRef(snippets.snippets);
  snippetList.current = snippets.snippets;
  useEffect(() => {
    const completion = installSnippetCompletion(monaco, () => snippetList.current);
    return () => completion.dispose();
  }, []);
  useEffect(() => {
    const yaml = activateYAMLSupport(monaco);
    return () => yaml.dispose();
  }, []);
  const autoSave = useAutoSave(session, appearance.autoSaveInterval);
  const largeFileNotice = useLargeFileNotice(session, {
    suppressed: appearance.largeFileNoticeSuppressed,
    onSuppress: () => update({ largeFileNoticeSuppressed: true }),
  });
  const { dialog, show, finish, decideClose } = useDialogs();
  useLargeFileConfirmation(session, show);
  const split = useSplitEditors(session);
  const singleGroup = split.layout === 'single';
  const jsonPreview = useDocumentPreview(session);
  const workspace = useWorkspace({ platform: session.platform });
  const restoredSidebar = useRef(false);
  useEffect(() => {
    if (!restoredSidebar.current && workspace.restored && workspace.root?.id === workspace.restoredRootId) {
      restoredSidebar.current = true;
      update({ sidebar: true });
    }
  }, [workspace.restored, workspace.restoredRootId, workspace.root?.id]);
  const comparison = useDocumentComparison(session);
  useRendererViewRecovery({ session, split, comparison, workspace });
  const workspaceComparison = useWorkspaceComparison(workspace.store, comparison);
  const workspaceFiles = useWorkspaceFileOperations({ workspace: workspace.store, session });
  const annotations = useAnnotationControls({ session, split, workspace: workspace.store, locale, show });
  const notifications = useNotifications({ session });
  const searchRuntime = useRef({ blocked: false });
  const search = useEditorSearch({ session, split, runtime: searchRuntime,
    onReplacementCompleted: notifications.replacementCompleted });
  const folderNavigation = useRef(null);
  const folderSearch = useFolderSearch({ workspaceStore: workspace.store, documentSession: session,
    openResult: async request => {
      if (!await comparison.prepareChange()) return;
      folderNavigation.current?.();
      return openFolderSearchDocument({ session, workspace: workspace.store, split, comparison, ...request,
        onReveal: (editor, model, selection) => folderSearch.store.revealHighlights(editor, model, selection, request.request) });
    } });
  const folderReplace = useFolderReplace({ folderSearch, documentSession: session });
  const scriptRuntime = useRef({ blocked: false });
  const externalHolder = useRef(null);
  const markdownRuntime = useRef({ blocked: false });
  const markdownPreview = useMarkdownPreview({ session, split,
    enabled: singleGroup && jsonPreview.enabled && focus.mode === 'normal' && !comparison.comparison
      && documentPreviewKind(session.entries.get(session.activeId)) === 'markdown',
    getBlocked: () => markdownRuntime.current.blocked || !!externalHolder.current?.getSnapshot().busy,
    onClose: jsonPreview.controller.close, onCopied: notifications.store.copiedToClipboard });
  const htmlPreview = useHTMLPreview({ session, split,
    enabled: singleGroup && jsonPreview.enabled && focus.mode === 'normal' && !comparison.comparison
      && documentPreviewKind(session.entries.get(session.activeId)) === 'html',
    onClose: jsonPreview.controller.close });
  const markdownInspection = useMarkdownInspection({ session, split,
    getBlocked: () => markdownRuntime.current.inspectionBlocked || !!externalHolder.current?.getSnapshot().busy });
  const sqlPreview = useSQLTablePreview({ split });
  const markdownImages = useMarkdownImages({ session, split,
    getBlocked: () => markdownRuntime.current.editingBlocked || !!externalHolder.current?.getSnapshot().busy,
    notify: notifications.store.notify, show,
    onConverted: target => {
      if ((split.controller?.layout ?? split.layout) === 'single' && target.documentId === session.activeId
        && !jsonPreview.controller.getSnapshot().enabled) jsonPreview.controller.toggle(target.documentId);
    } });
  const ai = useAI({ session, split, show, notify: notifications.store.notify, platform: session.platform });
  const extensionRuntime = useRef({ blocked: true, writeBlocked: true, parts: [] });
  const historyHolder = useRef(null);
  const extensions = useWorkspaceExtensions({ session, split, runtime: extensionRuntime,
    getBlocked: () => extensionRuntime.current.blocked || !!externalHolder.current?.getSnapshot().busy,
    getWriteBlocked: () => extensionRuntime.current.writeBlocked || !!externalHolder.current?.getSnapshot().busy,
    isExtensionProtected: () => extensionProtected(extensionRuntime.current.parts),
    services: { markdownImages: markdownImages.controller, runAction: (...args) => windowActions.current?.(...args),
      ai: ai?.controller, notify: notifications.store.notify, show, workspace: workspace.store, comparison,
      comparisonBlocked: () => extensionRuntime.current.comparisonBlocked || !!externalHolder.current?.getSnapshot().busy,
      cancelNavigation: () => { folderNavigation.current?.(); folderSearch.store.cancelNavigation(); },
      noteWorkspaceWrite: result => historyHolder.current?.store.noteExecution(result) } });
  extensionRuntime.current.parts = extensions;
  const markdownEditing = useMarkdownEditing({ session, split,
    getBlocked: () => markdownRuntime.current.editingBlocked || !!externalHolder.current?.getSnapshot().busy,
    onInspect: markdownInspection.controller.open, externalActions: { ...markdownImages.controller.externalActions,
      'ai.humanize': () => { void windowActions.current?.('ai-humanize-markdown'); return true; },
      ...Object.assign({}, ...extensions.map(part => part.markdownActions ?? {})) } });
  const markdownFormOpen = !!markdownEditing.linkDialog || !!markdownEditing.tableDialog || markdownImages.open;
  const writingAssistantOpen = useWritingAssistantOpen(ai);
  const markdownModal = markdownFormOpen || markdownInspection.open;
  const macImport = useMacImport({ session, show, appearance: { appearance, update }, focus, snippets, search,
    extensionLists: extensions.flatMap(part => part.macImportLists ?? []), sqlPreview });
  const modalBlocked = !!dialog || markdownModal || writingAssistantOpen || macImport.open;
  const xmlValidation = useXMLValidation({ session, split,
    getBlocked: () => !!comparison.comparison });
  const scripts = useScripts({ session, split, runtime: scriptRuntime,
    beforeRun: () => prepareScriptWorkspaceRun({ runtime: scriptRuntime, annotations, search, focus }),
    onReport: () => prepareScriptWorkspaceReport({ search, focus }),
    onPackageCompleted: notifications.store.scriptPackageCompleted,
    getExternalBusy: () => !!externalHolder.current?.getSnapshot().busy || extensionProtected(extensions) });
  const batchHistory = useBatchHistory({ workspace: workspace.store, documentSession: session, execution: folderReplace,
    additionalExecution: extensionFileOperation(extensions),
    onRestored: event => Promise.all(extensionRuntime.current.parts.map(part => part.historyRestored?.(event))) });
  historyHolder.current = batchHistory;
  const [statistics, setStatistics] = useState({});
  const windowActions = useRef(null);
  const scriptWindow = useScriptWindowHost({ platform: session.platform, enabled: desktopAvailable,
    scripts, appearance, locale, onError: scripts.actions.fail, onQuit: () => windowActions.current?.('quit') });
  scripts.windowHost = desktopAvailable ? scriptWindow.host : null;
  const shortcut = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+';
  // Script panel sections of extensions reach their main-window actions with the
  // panel state; the script window reaches the same actions through its channel.
  scripts.extensionActions = extensionScriptActions(extensions);
  const latestScripts = useRef(scripts);
  latestScripts.current = scripts;
  const scriptPanelActions = useMemo(() => ({ ...scripts.actions, extension: async (name, ...args) =>
    latestScripts.current.extensionActions[name]?.(latestScripts.current.panel, ...args) }), [scripts.actions]);
  const exportActions = useExportActions({ session, show, notify: notifications.store.notify, locale });
  const { action, busy: actionBusy, isBusy: isActionBusy, reportError, cancelPendingNavigation } = useAppActions({ session, activeId, dialog, show, decideClose,
    appearance, update, toggle, split, comparison, workspaceComparison, workspaceFiles, shortcut, focus, annotations, search, folderSearch, folderReplace, batchHistory, scripts, jsonPreview, extensions, markdownEditing, markdownInspection, markdownImages, exportActions, ai, macImport: macImport.controller, notify: notifications.store.notify, workspace: workspace.store,
    getExternalBusy: () => !!externalHolder.current?.getSnapshot().busy });
  windowActions.current = action;
  useEffect(() => {
    const open = event => {
      if (!event.ctrlKey || event.repeat || event.defaultPrevented || !matchesPrompter(event, prompterKeys().keys[0])) return;
      event.preventDefault();
      void windowActions.current('prompter');
    };
    window.addEventListener('keydown', open);
    return () => window.removeEventListener('keydown', open);
  }, []);
  folderNavigation.current = cancelPendingNavigation;
  const extensionModalOpen = extensionModal(extensions);
  const extensionStatus = extensionNotice(extensions);
  const statusNotice = workspaceStatusNotice({ extensionStatus, search, scripts, workspaceFiles, workspaceComparison });
  const messageHistory = useStatusMessageHistory({ notice: statusNotice, notification: notifications.current });
  const titleSuffix = extensions.find(part => part.titleSuffix)?.titleSuffix ?? '';
  const scriptSaveOpen = !!scripts.saveCopy.open || !!scripts.packages.open || !!scripts.packages.busy
    || !!scripts.pinnedRun.open || scripts.demo.controller.protected();
  const otherProtectedFileOperation = folderReplace.executing || batchHistory.restoring || !!session.fileRenamePending;
  const protectedFileOperation = otherProtectedFileOperation || extensionFileOperation(extensions);
  const protectedScriptComputation = scriptComputationFileBlocked({ session, folderReplace, batchHistory, extensions });
  const shareBusy = scripts.share.busy;
  extensionRuntime.current.writeBlocked = actionBusy || restoring || otherProtectedFileOperation || batchHistory.open
    || modalBlocked || scriptSaveOpen || shareBusy || !!annotations.panel || !!annotations.menu
    || search.snapshot.busy || search.snapshot.open || folderReplace.open || scripts.snapshot.busy || !!scripts.snapshot.preview;
  // Share preparation checks other work without rejecting its own active request.
  scriptRuntime.current.shareBlocked = actionBusy || restoring || protectedFileOperation
    || batchHistory.open || modalBlocked || scriptSaveOpen || !!comparison.comparison || extensionModalOpen
    || !!annotations.panel || !!annotations.menu || search.snapshot.busy || search.snapshot.open
    || folderReplace.open || !!scripts.snapshot.preview
    || !!session.saves.size || !!session.diskReads.size;
  // Demo reruns use their own immutable sample. Do not count their own dialog
  // as a reason to reject execution, while ordinary actions remain protected.
  scriptRuntime.current.demoBlocked = actionBusy || restoring || protectedFileOperation || batchHistory.open
    || modalBlocked || !!comparison.comparison || shareBusy || extensionModalOpen;
  scriptRuntime.current.packageConfirmationBlocked = actionBusy || restoring || protectedFileOperation
    || batchHistory.open || modalBlocked || !!scripts.saveCopy.open || !!comparison.comparison
    || !!annotations.panel || !!annotations.menu || !!scripts.pinnedRun.open || shareBusy || extensionModalOpen;
  scriptRuntime.current.pinnedConfirmationBlocked = actionBusy || restoring || protectedScriptComputation
    || batchHistory.open || modalBlocked || !!scripts.saveCopy.open || !!scripts.packages.open
    || !!scripts.packages.busy || !!comparison.comparison || shareBusy || extensionModalOpen;
  updateScriptWorkspaceRuntime(scriptRuntime,
    actionBusy || restoring || protectedFileOperation || batchHistory.open || modalBlocked || scriptSaveOpen || !!comparison.comparison || shareBusy || extensionModalOpen,
    !!annotations.panel || !!annotations.menu,
    actionBusy || restoring || protectedScriptComputation || batchHistory.open || modalBlocked || scriptSaveOpen || !!comparison.comparison || shareBusy || extensionModalOpen);
  scriptRuntime.current.externalBlocked = modalBlocked || !!annotations.panel || !!annotations.menu || extensionModalOpen;
  const external = useExternalOpenFiles({ session, packageController: scripts.packageController,
    getBlocked: () => {
      const root = workspace.store.getSnapshot(), replace = folderReplace.store.getSnapshot(), history = batchHistory.store.getSnapshot();
      const editorSearch = search.controller.getSnapshot();
      const parts = extensionRuntime.current.parts;
      return isActionBusy() || extensionProtected(parts) || extensionFileOperation(parts) || extensionModal(parts) || session.restoring || !!session.fileRenamePending || !!session.saves.size || !!session.diskReads.size
        || root.picking || root.closing || root.openingSaved || root.restoring
        || replace.executing || replace.open || history.restoring || history.open
        || editorSearch.busy || editorSearch.open || scripts.isExternalBlocked();
    }, onError: reportError,
    onDocumentOpening: async () => {
      if (!await comparison.prepareChange()) return false;
      cancelPendingNavigation(); folderSearch.store.cancelNavigation(); return true;
    },
    onDocumentOpened: () => { cancelPendingNavigation(); folderSearch.store.cancelNavigation(); comparison.close(); split.focus('primary'); },
    openWorkspace: async id => {
      if (!await comparison.prepareChange()) return false;
      if (await workspace.store.openExternal(id)) update({ sidebar: true });
      return true;
    },
    onNotice: (key, params) => notifications.store.notify(key, params, 'warning'),
  });
  externalHolder.current = external.controller;
  searchRuntime.current.blocked = scriptRuntime.current.blocked || scripts.panel.open || !!scripts.snapshot.preview;
  const baseBusy = actionBusy || external.busy || restoring || search.snapshot.busy || protectedFileOperation || batchHistory.open || scriptSaveOpen || shareBusy || !!scripts.snapshot.preview || extensionModalOpen;
  const busy = baseBusy || markdownModal;
  const scriptBusy = scriptRuntime.current.runBlockedWithoutAnnotations || external.busy || search.snapshot.busy || !!scripts.snapshot.preview;
  const basePaused = baseBusy || !!dialog || !!comparison.comparison || !!annotations.panel || !!annotations.menu || !!scripts.snapshot.preview;
  const paused = basePaused || markdownModal;
  // Native link/table dialogs make the underlying editor inert. Monaco must
  // remain writable for executeEdits after their captured target is confirmed.
  const editorPaused = basePaused || markdownInspection.open;
  const markdownFileBusy = !!session.saves.size || !!session.diskReads.size || !!session.fileRenamePending;
  markdownRuntime.current.blocked = paused || markdownFileBusy;
  markdownRuntime.current.editingBlocked = basePaused || markdownInspection.open || markdownFileBusy;
  markdownRuntime.current.inspectionBlocked = basePaused || markdownFormOpen || markdownFileBusy;
  // An extension's dialog may confirm its own captured target, while every
  // other file/dialog operation continues to block that confirmation.
  extensionRuntime.current.comparisonBlocked = actionBusy || external.busy || restoring || search.snapshot.busy || search.snapshot.open
    || otherProtectedFileOperation || batchHistory.open || scriptSaveOpen || shareBusy || !!scripts.snapshot.preview
    || scripts.snapshot.busy || folderReplace.open || modalBlocked || !!annotations.panel || !!annotations.menu;
  extensionRuntime.current.blocked = extensionRuntime.current.comparisonBlocked || !!comparison.comparison;
  const jsonTarget = session.entries.get(session.activeId);
  const previewKind = documentPreviewKind(jsonTarget);
  const structureAvailable = singleGroup && focus.mode === 'normal' && !comparison.comparison && !!structuredPreviewKind(jsonTarget);
  const jsonToolsVisible = structureAvailable && isJSONPreviewEntry(jsonTarget);
  const jsonPreviewVisible = singleGroup && focus.mode === 'normal' && !comparison.comparison
    && (structureAvailable || previewKind === 'csv' || previewKind === 'sql') && jsonPreview.enabled;
  const previewVisible = singleGroup && focus.mode === 'normal' && !comparison.comparison && jsonPreview.available && jsonPreview.enabled;
  const wasPaused = useRef(paused);
  const target = split.resolveTarget();
  const focused = documents.find((document) => document.id === target.documentId) ?? active;
  const focusedStatistics = statistics[target.role];
  const visibleStatistics = focused && focusedStatistics?.documentId === focused.id ? focusedStatistics : { line: 1, column: 1 };
  useExternalChanges(session, busy || modalBlocked || !!scripts.snapshot.preview);
  useDesktopEvents(action, reportError);
  useScriptNativeMenu({ platform: session.platform, library: scripts.library, locale,
    ready: !!active && !scriptBusy, running: scripts.snapshot.busy, onError: reportError });
  useFocusModeEscape(shell, focus.mode, busy || modalBlocked || search.snapshot.open || scripts.panel.open || !!scripts.snapshot.preview, focus.exit);
  useEffect(() => { if (search.snapshot.open) scripts.actions.closeReport(); }, [search.snapshot.open]);
  useEffect(() => { if (comparison.comparison) annotations.close(); }, [comparison.comparison]);
  useEffect(() => {
    if (!appearance.sidebar || focus.mode !== 'normal') folderSearch.store.closeResults();
  }, [appearance.sidebar, focus.mode, folderSearch.store]);
  useEffect(() => {
    if (!appearance.sidebar || focus.mode !== 'normal' || !folderSearch.expanded) folderReplace.store.closePreview();
  }, [appearance.sidebar, focus.mode, folderSearch.expanded, folderReplace.store]);
  useEffect(() => {
    folderSearch.store.setTemporarilyHidden(actionBusy || modalBlocked || scriptSaveOpen || !!annotations.panel || !!annotations.menu || search.snapshot.open || scripts.panel.open || !!scripts.snapshot.preview || folderReplace.open || folderReplace.executing || batchHistory.open || batchHistory.restoring);
  }, [actionBusy, modalBlocked, scriptSaveOpen, annotations.panel, annotations.menu, search.snapshot.open, scripts.panel.open, scripts.snapshot.preview, folderReplace.open, folderReplace.executing, batchHistory.open, batchHistory.restoring, folderSearch.store]);
  useEffect(() => {
    folderReplace.store.setTemporarilyHidden(actionBusy || modalBlocked || scriptSaveOpen || !!annotations.panel || !!annotations.menu || search.snapshot.open || scripts.panel.open || !!scripts.snapshot.preview || batchHistory.open || batchHistory.restoring);
  }, [actionBusy, modalBlocked, scriptSaveOpen, annotations.panel, annotations.menu, search.snapshot.open, scripts.panel.open, scripts.snapshot.preview, batchHistory.open, batchHistory.restoring, folderReplace.store]);
  const extensionsHidden = focus.mode !== 'normal' || actionBusy || modalBlocked || scriptSaveOpen
    || !!annotations.panel || !!annotations.menu || search.snapshot.open || !!scripts.snapshot.preview
    || folderReplace.open || folderReplace.executing || batchHistory.open || batchHistory.restoring;
  useEffect(() => {
    extensionRuntime.current.parts.forEach(part => part.setTemporarilyHidden?.(extensionsHidden));
  }, [extensionsHidden]);
  const idleWelcome = active?.welcome && documents.length === 1 && singleGroup
    && !extensionsHidden && !editorPaused && !scripts.panel.open;
  useEffect(() => {
    if (!idleWelcome || !desktopAvailable || !navigator.platform.startsWith('Win')) return;
    return watchWelcomeMemory(window, idle => desktop.setWelcomeIdle(idle).catch(() => {}));
  }, [idleWelcome]);

  const colors = minimalColors(focus.preferences);
  const editorAppearance = useMemo(() => ({ ...appearance,
    ...(focus.mode === 'minimal' ? { fontSize: focus.preferences.fontSize } : {}) }),
    [appearance, focus.mode, focus.preferences.fontSize]);

  useEffect(() => {
    // Release builds carry the product name only; development builds say so.
    const product = import.meta.env?.DEV ? `${productName} · ${t('app.development')}` : productName;
    desktop.setTitle(`${active?.dirty ? '● ' : ''}${active?.name ?? productName} — ${product}${titleSuffix ? ` · ${titleSuffix}` : ''}`).catch(reportError);
  }, [active?.name, active?.dirty, locale, titleSuffix]);
  const toolbarCompact = toolbarIsCompact(appearance);
  useEffect(() => {
    document.documentElement.lang = locale;
    desktop.setMenuLabels(nativeMenuLabels(toolbarCompact)).catch(reportError);
  }, [locale, toolbarCompact]);
  useEffect(() => {
    if (wasPaused.current && !paused && !document.activeElement?.closest('.workspace-tree, .folder-search-sidebar, .folder-search-results-panel, .folder-replace-preview, .script-panel')) split.focus();
    wasPaused.current = paused;
  }, [paused, split]);

  return <EditorThemeProvider appearance={appearance}><IconPackProvider id={appearance.iconPackId}><div className="workspace-window">
    <FileNavigationHeader shortcut={shortcut} sidebarWidth={appearance.sidebar && focus.mode === 'normal' ? appearance.sidebarWidth : 0}
      busy={busy || modalBlocked} canNavigateBack={session.getSnapshot().canNavigateBack}
      canNavigateForward={session.getSnapshot().canNavigateForward} onAction={action} />
    <div className="app-shell" ref={shell} data-focus-mode={focus.mode}
    style={{ '--minimal-editor-background': colors.background, '--minimal-editor-text': colors.foreground }}>
    {appearance.sidebar && <WorkspaceSidebar width={appearance.sidebarWidth} onWidthChange={(sidebarWidth) => update({ sidebarWidth })}
      workspace={workspace} folderSearch={folderSearch} folderReplace={folderReplace} extensionSections={extensions.map(part => part.sidebar).filter(Boolean)} batchHistory={batchHistory} comparisonBaseline={workspaceComparison.baseline} activePath={active?.path} busy={busy || modalBlocked} onAction={action} />}
    <main className="main-area">
      <LoadingPreview session={session} />
      <Toolbar onAction={action} busy={busy || modalBlocked} scriptBusy={scriptBusy} active={focused} primaryActive={active} documents={documents}
        comparison={comparison.comparison} comparisonMode={comparison.mode} appearance={appearance} updateAppearance={update} recent={recent} recentWarning={recentWarning} focusMode={focus.mode}
        snippets={snippets} snippetTarget={target} scripts={scripts} previewAvailable={singleGroup && jsonPreview.available} editorLayout={split.layout}
        previewEnabled={previewVisible} ai={ai} />
      <TabBar documents={documents} activeId={activeId} onActivate={(id) => action('activate-tab', id)}
        onClose={(id) => action('close', id)} onNew={() => action('new')} busy={busy || modalBlocked}
        onMove={(id, index) => { const history = batchHistory.store.getSnapshot(); if (!markdownModal && !scriptSaveOpen && !folderReplace.store.getSnapshot().executing && !session.fileRenamePending && !history.open && !history.restoring) session.moveDocument(id, index); }} onAction={action} canReopen={canReopen}
        canPreview={id => !!primaryPreviewEntry(session, id)} previewActiveId={previewVisible ? activeId : null}
        extraMenuItems={id => contributions('tabMenuItems').filter(item => item.available(session.entries.get(id)))
          .map(item => [item.id, item.labelKey, false, undefined, item.badge])} />
      {!desktopAvailable && <div className="development-notice">{t('app.browser_preview')}</div>}
      {restoring && <div className="development-notice" role="status">{t('app.restoring_tabs')}</div>}
      {recoveryWarning && <div className="development-notice recovery-warning" role="alert" title={recoveryWarning}>{t('app.recovery_warning')}</div>}
      {monitorWarning && <div className="development-notice recovery-warning" role="alert" title={monitorWarning}>{t('app.disk_monitor_failed')}</div>}
      {storageWarning && <div className="development-notice recovery-warning" role="alert">{t('app.preferences_save_failed')}</div>}
      {focus.storageWarning && <div className="development-notice recovery-warning" role="alert">{t('app.preferences_save_failed')}</div>}
      {search.snapshot.storageWarning && <div className="development-notice recovery-warning" role="alert">{t('app.preferences_save_failed')}</div>}
      <AutoSaveNotice warning={autoSave.warning} />
      <ScriptStatusNotice state={scripts.snapshot} panelOpen={scripts.panel.open} />
      {annotations.warning && <div className="development-notice recovery-warning" role="alert">
        {t('app.annotations_storage_failed')}
        <button onClick={annotations.retry} disabled={annotations.saving || busy || modalBlocked}>{t('app.annotations_retry')}</button>
      </div>}
      {annotations.status && <div className="development-notice" role="status">{t(annotations.status)}</div>}
      {active?.unloaded && <DeferredFileNotice key={activeId} session={session} active={active} reportError={reportError} />}
      <DiskChangeBanner document={focused} onAction={action} busy={busy || modalBlocked || !!focused?.saving} />
      <LargeFileNotice notice={largeFileNotice.notice} onDismiss={largeFileNotice.dismiss} onSuppress={largeFileNotice.suppress} />
      <div className="document-content preview-shell">
        <div className="document-editor-container" hidden={!!comparison.comparison}>
          <MarkdownPreviewArea state={markdownPreview} controller={markdownPreview.controller} busy={paused} fontSize={editorAppearance.fontSize}>
          <ImagePreviewArea entry={session.entries.get(activeId)} documentId={activeId} split={split} busy={paused}
            viewOnly={isViewOnlyImageEntry(session.entries.get(activeId))} onClose={() => action('preview-close')}
            visible={focus.mode === 'normal' && !comparison.comparison && documentPreviewKind(session.entries.get(activeId)) === 'image'
              && singleGroup && (jsonPreview.enabled || isViewOnlyImageEntry(session.entries.get(activeId)))}>
          <HTMLPreviewArea state={htmlPreview} controller={htmlPreview.controller} split={split} busy={paused}>
          <StructuredPreviewArea session={session} split={split} enabled={jsonPreviewVisible} kind={previewKind} locale={locale} notify={notifications.store.notify} busy={paused}
            onClose={() => action('preview-close')}>
          <SplitEditorArea session={session} active={active} split={split} appearance={editorAppearance} busy={editorPaused} onAction={action}
            annotationStore={annotations.store} onAnnotationMenu={annotations.openMenu}
            onStatistics={(role, value, documentId) => setStatistics((previous) => ({ ...previous, [role]: { ...value, documentId } }))}>
            {active?.welcome && !search.snapshot.open && <Welcome onAction={action} shortcut={shortcut} recent={recent} recentWarning={recentWarning} onStart={() => {
              session.startEditing(activeId); split.focus('primary');
            }} />}
            {isSQLEntry(active && session.entries.get(activeId)) && !active.welcome && !comparison.comparison
              && <SQLToolsButton enabled={sqlPreview.enabled} onChange={sqlPreview.setEnabled} disabled={paused}
                items={[...(singleGroup ? [{ id: 'preview', label: t(previewVisible ? 'app.hide_preview' : 'app.preview'), onSelect: () => action('preview') }] : []),
                  ...contributions('sqlToolItems').map(({ id, Icon, label }) => ({ id, Icon, label: label(), onSelect: () => action(id, activeId, { editorRole: 'primary' }) }))]} />}
            {jsonToolsVisible && <JSONToolsToolbar documentId={activeId} busy={paused}
              canFormat={isJSONFormattingModel(jsonTarget?.buffer) && !active?.saving && !active?.readOnlyInEditor
                && !session.saves.has(activeId) && !session.diskReads.has(activeId)}
              previewEnabled={jsonPreviewVisible} onAction={action} extensions={extensions} />}
            {extensions.map((part, index) => <Fragment key={index}>{part.editorControls?.({ structureAvailable, previewKind })}</Fragment>)}
            <MarkdownEditingControls state={markdownEditing} controller={markdownEditing.controller} />
            <XMLValidationFeature state={xmlValidation.snapshot} actions={xmlValidation.actions} disabled={paused} />
          </SplitEditorArea>
          </StructuredPreviewArea>
          </HTMLPreviewArea>
          </ImagePreviewArea>
          </MarkdownPreviewArea>
        </div>
        {comparison.comparison && (extensions.map(part => part.comparisonView?.({ comparison: comparison.comparison,
          mode: comparison.mode, appearance: editorAppearance, busy: busy || modalBlocked || !!annotations.panel || !!annotations.menu,
          onAction: action })).find(Boolean)
          ?? <DocumentComparisonArea comparison={comparison.comparison} mode={comparison.mode}
            theme={appearance.theme} themePackId={appearance.themePackId} clipboardPlatform={session.platform} />)}
      </div>
      {focus.mode === 'normal' && <EditorSearchResults state={search.snapshot} actions={search.controller} />}
      {focus.mode === 'normal' && !search.snapshot.open && <ScriptReportPanel state={scripts.snapshot} actions={scripts.actions} />}
      {focus.mode === 'normal' && extensions.map((part, index) => <Fragment key={index}>{part.panel}</Fragment>)}
      <StatusBar active={focused} statistics={visibleStatistics} onAction={action} busy={paused || focused?.saving}
        messageHistory={messageHistory} clipboardPlatform={session.platform} onError={reportError}
        extraItems={extensions.map((part, index) => part.statusItems && <Fragment key={index}>{part.statusItems}</Fragment>)}
        notice={statusNotice}
        wordWrap={appearance.wordWrap} fontSize={appearance.fontSize} autoSave={autoSave}
        bookmarks={annotations.store.getItems({ documentId: focused?.id, scope: annotations.store.preferredScope(focused?.id) }).length}
        markers={annotations.store.getItems({ documentId: focused?.id, scope: annotations.store.preferredScope(focused?.id), type: 'marker' })}
        draftRecoveryFailed={!session.recoveryReady || !!session.persistenceWarning} />
      <NotificationOverlay item={notifications.current} onDismiss={notifications.dismiss} />
      {ai?.controller && <AIActivity controllers={[ai.controller, ai.writing.activity]} />}
      {ai?.writing && <WritingAssistantDialog controller={ai.writing} clipboardPlatform={session.platform} />}
      <MacImportDialog controller={macImport.controller} clipboardPlatform={session.platform} />
    </main>
    <MarkdownEditingDialogs state={markdownEditing} controller={markdownEditing.controller} />
    <MarkdownImageDialogs state={markdownImages} editTools={extensions.flatMap(part => part.markdownImageEditTools ?? [])} />
    <MarkdownInspectionDialog state={markdownInspection} controller={markdownInspection.controller} />
    {extensions.map((part, index) => <Fragment key={index}>{part.dialogs}</Fragment>)}
    {dialog && <Dialog key={dialog.type} dialog={dialog} finish={finish} appearance={appearance} updateAppearance={update}
      clipboardPlatform={session.platform} snippets={snippets} />}
    <FocusControls mode={focus.mode} preferences={focus.preferences} onChange={focus.update} onExit={focus.exit} />
    <AnnotationOverlays controls={annotations} onAction={action} />
    <EditorSearchPanel state={{ ...search.snapshot, group: singleGroup ? null : ['primary', 'secondary', 'tertiary', 'quaternary'].indexOf(split.focusedRole) + 1 }} actions={search.controller} />
    <FolderSearchResultsPanel state={folderSearch} actions={folderSearch.store} />
    <FolderReplacePreview state={folderReplace} actions={folderReplace.store} />
    <BatchHistoryDetails state={batchHistory} actions={batchHistory.store} appearance={appearance} />
    {!scriptWindow.ownsPanel && <LazyScriptPanel state={scripts.panel} actions={scriptPanelActions} appearance={appearance} clipboardPlatform={session.platform} />}
    {!scriptWindow.ownsPanel && <ScriptPackageImportDialog state={scripts.packages} actions={scripts.actions} />}
    <ScriptPinnedRunDialog state={scripts.pinnedRun} actions={scripts.actions} />
    {!scriptWindow.ownsPanel && <ScriptDemoDialog state={scripts.demo.snapshot} actions={scripts.demo.actions} clipboardPlatform={session.platform} />}
    <ScriptDiffPreview state={scripts.snapshot} actions={scripts.actions} appearance={appearance} clipboardPlatform={session.platform} />
  </div></div></IconPackProvider></EditorThemeProvider>;
}
