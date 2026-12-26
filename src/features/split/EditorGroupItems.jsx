import { t } from '../../i18n/zh-Hans.js';
import './editorGroupMenu.css';

export function EditorGroupItems({ readOnly = false, onSelect }) {
  return <div className="editor-group-menu" role="group" aria-label={t('app.open_in_editor_group')}>
    <p className="editor-group-menu-title">{t('app.open_in_editor_group')}</p>
    <div className="editor-group-menu-items">
      {[1, 2, 3, 4].map(number => <button key={number} type="button" role="menuitem"
        disabled={readOnly && number !== 1} onClick={() => onSelect(number)}>
        {t('app.editor_group_number_placeholder', { number })}</button>)}
    </div>
  </div>;
}
