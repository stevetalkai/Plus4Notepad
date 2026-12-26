import { t } from '../../i18n/zh-Hans.js';
import { TOOLBAR_ITEMS, ESSENTIALS_HIDDEN, normalizeToolbarHidden } from './toolbarVisibility.js';
import './toolbarSettings.css';

export function ToolbarVisibilitySettings({ appearance, update }) {
  const hidden = normalizeToolbarHidden(appearance.toolbarHiddenItems);
  return <section className="toolbar-visibility-settings" aria-labelledby="toolbar-visibility-title">
    <div className="toolbar-settings-heading"><h3 id="toolbar-visibility-title">{t('app.toolbar.section')}</h3>
      <div><button onClick={() => update({ toolbarHiddenItems: [...ESSENTIALS_HIDDEN] })}>{t('app.toolbar.essentials')}</button>
        <button disabled={!hidden.length} onClick={() => update({ toolbarHiddenItems: [] })}>{t('app.toolbar.show_all')}</button></div>
    </div>
    <div className="toolbar-settings-grid">{TOOLBAR_ITEMS.map(item => <label key={item.id}>
      <input type="checkbox" checked={!hidden.includes(item.id)} onChange={event => update({
        toolbarHiddenItems: event.target.checked ? hidden.filter(id => id !== item.id) : [...hidden, item.id],
      })} />{t(item.label)}
    </label>)}</div>
    <p>{t('app.toolbar.hint', { settings: t('app.settings'), about: t('app.about') })}</p>
  </section>;
}
