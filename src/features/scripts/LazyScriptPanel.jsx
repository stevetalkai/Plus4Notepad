import { lazy, Suspense } from 'react';

const ScriptPanel = lazy(() => import('./ScriptPanel.jsx').then(module => ({ default: module.ScriptPanel })));

// The native script window has its own entry. Only load the embedded fallback
// when the user actually opens it or starts a save-copy dialog.
export function LazyScriptPanel(props) {
  if (!props.state.open && !props.state.saveCopy?.open) return null;
  return <Suspense fallback={null}><ScriptPanel {...props} /></Suspense>;
}
