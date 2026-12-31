import { useSyncExternalStore } from 'react';
import { t } from '../../../i18n/zh-Hans.js';
import { loadingPreview } from './loadingPreview.js';
import './loadingPreview.css';

export function LoadingPreview({ session }) {
  const state = loadingPreview(session);
  const snapshot = useSyncExternalStore(state.subscribe, state.getSnapshot);
  if (!snapshot) return null;
  return <section className="streamed-preview-card" aria-busy="true">
    <strong>{snapshot.name}</strong>
    <div>{t('app.streamed_document.loading')} <span>{snapshot.percent}%</span></div>
    <progress value={snapshot.percent} max={100} />
    {snapshot.ready && <pre aria-hidden="true" dir="auto">{snapshot.lines.join('\n')}</pre>}
  </section>;
}
