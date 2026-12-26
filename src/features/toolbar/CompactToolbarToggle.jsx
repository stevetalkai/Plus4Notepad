import { useEffect, useRef, useState } from 'react';
import { Minimize2, Maximize2 } from 'lucide-react';
import { t } from '../../i18n/zh-Hans.js';
import { toolbarIsCompact, toggleCompactToolbar } from './toolbarVisibility.js';
import './compactToolbar.css';

export function CompactToolbarToggle({ appearance, update, ready, disabled }) {
  const compact = toolbarIsCompact(appearance), ref = useRef(null);
  const [tip, setTip] = useState(false);
  const dismiss = () => { setTip(false); update({ toolbarCompactTipSeen: true }); };
  useEffect(() => {
    if (!ready || disabled || compact || appearance.toolbarCompactTipSeen) { setTip(false); return; }
    const timer = setTimeout(() => setTip(true), 1200);
    return () => clearTimeout(timer);
  }, [ready, disabled, compact, appearance.toolbarCompactTipSeen]);
  useEffect(() => {
    if (!tip) return;
    const outside = event => { if (!ref.current?.contains(event.target)) dismiss(); };
    const escape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation(); dismiss();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [tip, update]);
  const toggle = () => { setTip(false); update(toggleCompactToolbar(appearance)); };
  const Icon = compact ? Maximize2 : Minimize2;
  return <div className="compact-toolbar-control" ref={ref}>
    <button type="button" className={`compact-toolbar-toggle${compact ? ' is-compact' : ''}`}
      disabled={disabled} aria-pressed={compact} onClick={toggle}
      aria-label={t(compact ? 'app.toolbar.compact.restore' : 'app.toolbar.compact.enable')}
      title={t(compact ? 'app.toolbar.compact.restore_help' : 'app.toolbar.compact.enable_help')}><Icon size={16} /></button>
    {tip && <div className="compact-toolbar-tip" role="dialog" aria-modal="false" aria-labelledby="compact-toolbar-tip-title">
      <h3 id="compact-toolbar-tip-title">{t('app.toolbar.compact.tip_title')}</h3>
      <p>{t('app.toolbar.compact.tip_message')}</p>
      <div><button onClick={dismiss}>{t('app.toolbar.compact.tip_dismiss')}</button>
        <button className="primary-button" onClick={toggle}>{t('app.toolbar.compact.tip_try')}</button></div>
    </div>}
  </div>;
}
