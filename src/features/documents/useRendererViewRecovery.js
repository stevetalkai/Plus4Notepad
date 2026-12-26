import { useEffect, useRef } from 'react';
import { EDITOR_ROLES } from '../split/editorGroups.js';

const MAX_COMPARISON_VIEW_TEXT = 2 * 1024 * 1024;

export function useRendererViewRecovery({ session, split, comparison, workspace }) {
  const latest = useRef(null);
  latest.current = { split, comparison };
  useEffect(() => {
    const capture = () => {
      const { split, comparison } = latest.current;
      const controller = split.controller;
      const groups = Object.fromEntries(EDITOR_ROLES.map(role => [role, controller.documentId(role)]));
      const groupViews = Object.fromEntries(EDITOR_ROLES.map(role => {
        const editor = controller.reference(role)?.current;
        const model = session.getBuffer(groups[role]);
        return [role, model && editor?.getModel() === model ? editor.saveViewState?.() ?? null : null];
      }));
      const snapshot = comparison.comparison;
      const recoverable = snapshot && (snapshot.originalText?.length ?? 0) <= MAX_COMPARISON_VIEW_TEXT
        && (snapshot.modifiedText?.length ?? 0) <= MAX_COMPARISON_VIEW_TEXT;
      return { layout: split.layout, focusedRole: split.focusedRole, groups, groupViews,
        comparison: recoverable ? snapshot : null, comparisonMode: comparison.mode,
        comparisonView: session.captureComparisonView?.() ?? null };
    };
    session.captureRendererView = capture;
    return () => { if (session.captureRendererView === capture) session.captureRendererView = null; };
  }, [session]);

  useEffect(() => {
    if (session.restoring || !session.rendererViewState) return;
    const saved = session.rendererViewState;
    const controller = split.controller;
    const groupViews = {};
    for (const role of EDITOR_ROLES) {
      const view = saved.groupViews?.[role];
      const id = controller.documentId(role);
      if (!view || id !== saved.groups?.[role]) continue;
      const model = session.getBuffer(id);
      const editor = controller.reference(role)?.current;
      if (!model) continue;
      if (editor?.getModel() === model) editor.restoreViewState?.(view);
      else groupViews[role] = view;
    }

    const waitingForWorkspace = saved.comparison?.kind === 'workspace' && !workspace.initialized;
    if (saved.comparison && !waitingForWorkspace) {
      const restored = { ...saved.comparison, editorViewState: saved.comparisonView };
      if (restored.kind !== 'workspace' || workspace.restored && workspace.root?.id === restored.workspaceId) {
        if (restored.kind === 'workspace') restored.workspaceGeneration = workspace.root.generation;
        if (comparison.restore(restored)) comparison.setMode(saved.comparisonMode);
      }
    }
    session.rendererViewState = waitingForWorkspace || Object.keys(groupViews).length
      ? { ...saved, groupViews, comparison: waitingForWorkspace ? saved.comparison : null } : null;
  }, [session, session.restoring, split, comparison, workspace]);
}
