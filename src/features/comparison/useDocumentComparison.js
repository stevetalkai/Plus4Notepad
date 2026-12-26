import { useCallback, useEffect, useRef, useState } from 'react';
import { captureDocumentComparison, captureGroupComparison, comparisonSourcesAvailable, comparisonUsesDocument } from './documentComparison.js';
import { captureSavedComparison, captureClipboardComparison } from './comparisonSources.js';
import { t } from '../../i18n/zh-Hans.js';
import { captureComparisonRecovery, recoverComparison } from './comparisonRecovery.js';

function labelSourceComparison(snapshot) {
  return Object.freeze({ ...snapshot, fileName: snapshot.originalName,
    originalName: snapshot.kind === 'saved' ? `${snapshot.originalName} · ${t('app.saved_content')}` : snapshot.originalName,
    modifiedName: snapshot.kind === 'saved' ? `${snapshot.modifiedName} · ${t('app.current_content')}` : t('app.clipboard_content') });
}

export function useDocumentComparison(session) {
  const [comparison, setComparison] = useState(null);
  const [mode, setModeState] = useState('side-by-side');
  const current = useRef(null);
  const request = useRef(0);
  const previousSession = useRef(session);
  const lifecycle = useRef({});
  const recovering = useRef(null);
  const prepareChange = useCallback(() => lifecycle.current.prepareChange?.() ?? Promise.resolve(true), []);
  const close = useCallback(() => {
    if (lifecycle.current.canChange?.() === false) return false;
    request.current += 1; current.current = null; setComparison(null); return true;
  }, []);
  const commit = useCallback((snapshot) => {
    if (lifecycle.current.canChange?.() === false) return null;
    current.current = snapshot;
    setComparison(snapshot);
    setModeState('side-by-side');
    return snapshot;
  }, []);
  const restore = useCallback(snapshot => {
    if (current.current) return false;
    request.current += 1;
    current.current = snapshot; setComparison(snapshot); setModeState('side-by-side'); return true;
  }, []);
  const open = useCallback((primaryId, otherId) => {
    request.current += 1;
    return commit(captureDocumentComparison(session, primaryId, otherId));
  }, [session, commit]);
  const openPair = useCallback((firstId, secondId) => {
    request.current += 1;
    return commit(captureGroupComparison(session, firstId, secondId));
  }, [session, commit]);
  const openSource = useCallback(async (capture, primaryId) => {
    const revision = ++request.current;
    let snapshot;
    try { snapshot = await capture(session, primaryId); }
    catch (error) { if (request.current !== revision) return null; throw error; }
    if (request.current !== revision) return null;
    return commit(labelSourceComparison(snapshot));
  }, [session, commit]);
  const openSaved = useCallback((id) => openSource(captureSavedComparison, id), [openSource]);
  const openClipboard = useCallback((id) => openSource(captureClipboardComparison, id), [openSource]);
  const openWorkspace = useCallback(async (capture) => {
    const revision = ++request.current;
    const isCurrent = () => request.current === revision;
    let snapshot;
    try { snapshot = await capture(isCurrent); }
    catch (error) { if (!isCurrent()) return null; throw error; }
    if (!snapshot || !isCurrent()) return null;
    return commit(snapshot);
  }, [commit]);
  const setMode = useCallback((next) => setModeState(next === 'inline' ? 'inline' : 'side-by-side'), []);
  const toggleMode = useCallback(() => setModeState((value) => value === 'inline' ? 'side-by-side' : 'inline'), []);
  useEffect(() => {
    if (session.restoring || !Object.hasOwn(session, 'pendingComparison')) return;
    const pending = session.pendingComparison; delete session.pendingComparison;
    if (current.current || !pending) return;
    const recovered = recoverComparison(session, pending);
    if (recovered) {
      recovering.current = recovered.comparison;
      restore(recovered.comparison); setModeState(recovered.mode);
    }
  }, [session, session.restoring, session.recoveryEpoch, restore]);
  useEffect(() => {
    if (session.restoring || Object.hasOwn(session, 'pendingComparison')) return;
    if (recovering.current && comparison !== recovering.current) return;
    recovering.current = null;
    session.comparisonRecovery = captureComparisonRecovery(session, comparison, mode);
    session.comparisonVersion = (session.comparisonVersion ?? 0) + 1;
    session.publish();
  }, [session, comparison, mode, session.restoring]);
  useEffect(() => {
    if (previousSession.current !== session) { previousSession.current = session; close(); }
    const unsubscribeBeforeRemove = session.subscribeBeforeRemove((id) => {
      const detached = lifecycle.current.detachDocument?.(current.current, id, session);
      if (detached && detached !== current.current) {
        request.current += 1;
        current.current = detached; setComparison(detached); return;
      }
      // Clear the authoritative comparison state before the source is disposed.
      // The displayed comparison models contain independent text snapshots.
      if (comparisonUsesDocument(current.current, id)) close();
    });
    const unsubscribe = session.subscribe(() => {
      if (current.current && !(lifecycle.current.sourcesAvailable?.(current.current, session)
        ?? comparisonSourcesAvailable(session, current.current))) close();
    });
    return () => { unsubscribeBeforeRemove(); unsubscribe(); request.current += 1; current.current = null; };
  }, [session, close]);
  return { comparison, mode, open, openPair, openSaved, openClipboard, openWorkspace, close, setMode, toggleMode, lifecycle, prepareChange, restore };
}
