import { Columns2, Rows2, PanelsTopLeft, Square, Grid2X2 } from 'lucide-react';
import { Popover } from '../../components/Popover.jsx';
import { t } from '../../i18n/zh-Hans.js';

export const EDITOR_LAYOUTS = ['single', 'columns', 'rows', 'grid'];
const icons = { single: Square, columns: Columns2, rows: Rows2, grid: Grid2X2 };

export function EditorLayoutMenu({ layout = 'single', disabled, onAction }) {
  return <Popover className="editor-layout-menu" disabled={disabled}
    label={<><PanelsTopLeft size={15} aria-hidden="true" /><span>{t('app.editor_layout')}</span></>}>
    {close => <div role="menu" aria-label={t('app.editor_layout')}>
      {EDITOR_LAYOUTS.map(value => {
        const Icon = icons[value];
        return <button key={value} type="button" role="menuitemradio" aria-checked={layout === value}
          onClick={() => { close(); onAction(`editor-layout-${value}`); }}>
          <Icon size={15} aria-hidden="true" /><span>{t(`app.editor_layout_${value}`)}</span>
          <span aria-hidden="true">{layout === value ? '✓' : ''}</span>
        </button>;
      })}
      <hr /><button type="button" role="menuitem" onClick={() => { close(); onAction('editor-group-next'); }}>
        {t('app.move_tab_to_next_group')}</button>
    </div>}
  </Popover>;
}
