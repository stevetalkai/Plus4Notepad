import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { t } from '../../i18n/zh-Hans.js';
import { panel } from './bridge.js';
import { choices, matches, modifiers, names, original, preferences, save, valid, windowsBindings } from './keys.js';

const windows = navigator.userAgent.includes('Windows');
const captions = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };

export function useKeys(playback, toggleLock) {
  const [config, set] = useState(preferences);
  const [conflict, warn] = useState(false);
  const [busy, wait] = useState(false);
  const handlers = useRef(null);
  handlers.current = [null, playback.toggle, () => playback.step(-1), () => playback.step(1), toggleLock];
  const apply = async (next, startup = false) => {
    if (!valid(next)) { warn(true); return; }
    wait(true);
    try {
      if (windows && !(await invoke('configure_prompter_keys', { bindings: windowsBindings(next) }))) {
        throw new Error('shortcut unavailable');
      }
      warn(false);
      set(next);
      save(next);
    } catch {
      warn(true);
      if (startup) set({ ...next, global: false });
    } finally { wait(false); }
  };
  useEffect(() => {
    const stop = panel.listen('prompter-key', ({ payload }) => handlers.current[payload]?.());
    if (config.global) void apply(config, true);
    return () => { stop.then(remove => remove()); };
  }, []);
  useEffect(() => {
    const local = event => {
      if (windows && config.global) return;
      const index = config.keys.findIndex(keys => matches(event, keys));
      if (index > 0) {
        event.preventDefault();
        if (!event.repeat) handlers.current[index]();
      }
    };
    window.addEventListener('keydown', local);
    return () => window.removeEventListener('keydown', local);
  }, [config]);
  return { config, conflict, busy, apply };
}

export function KeySettings({ config, conflict, busy, apply }) {
  const change = (index, field, value) => {
    const keys = [...config.keys];
    keys[index] = { ...keys[index], [field]: value };
    apply({ ...config, keys });
  };
  return <details className="prompt-keys">
    <summary>{t('app.prompter_keys')}{conflict && ' ⚠'}</summary>
    <fieldset disabled={busy}>
      {windows && <label><input type="checkbox" checked={config.global}
        onChange={e => apply({ ...config, global: e.target.checked })} />{t('app.prompter_global')}</label>}
      {conflict && <p role="alert">{t('app.prompter_conflict')}</p>}
      {config.keys.map(({ key, modifier }, i) => <div key={i}>
        <span>{t(`app.prompter_${names[i]}`)}</span>
        <select value={modifier} aria-label={names[i] + ' +'} onChange={e => change(i, 'modifier', e.target.value)}>
          {modifiers.map(value => <option key={value}>{value}</option>)}
        </select>
        <select value={key} aria-label={names[i]} onChange={e => change(i, 'key', e.target.value)}>
          {choices.map(value => <option key={value} value={value}>{value === 'Space' ? t('app.prompter_space') : captions[value] ?? value}</option>)}
        </select>
      </div>)}
      <button onClick={() => apply(original)}>{t('app.prompter_reset')}</button>
      {windows && <small>{t('app.prompter_keys_hint')}</small>}
    </fieldset>
  </details>;
}
