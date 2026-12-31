// main 40484035 ToolbarVisibilityStore: store hidden IDs so new buttons stay visible.
export const TOOLBAR_ITEMS = [
  ['workspace', 'sidebar', 'folder_sidebar', true], ['modeSwitch', 'mode', 'display_mode'],
  ['openFile', 'open', 'open_file', true], ['save', 'save', 'save', true],
  ['saveAs', 'save-as', 'save_as', true], ['newTab', 'new', 'new_tab', true],
  ['search', 'find', 'search', true], ['bookmarks', 'bookmarks', 'bookmarks'],
  ['symbols', 'goto-symbol', 'symbols'], ['minimap', 'minimap', 'minimap'],
  ['columnSelect', 'column-selection', 'column_selection'], ['prompter', 'prompter', 'prompter_title'], ['snippets', 'snippets', 'snippets'],
  ['preview', 'preview', 'preview', true], ['fileHistory', 'history', 'file_history'],
  ['diff', 'compare', 'compare'], ['ai', 'ai', 'ai', true],
  ['editorLayout', 'editor-layout', 'editor_layout'],
  ['scriptWindow', 'scripts', 'scripts'], ['scriptList', 'script-list', 'script_list'],
  ['commandPalette', 'commands', 'command_palette', true],
].map(([id, action, label, essential = false]) => Object.freeze({ id, action, label: `app.${label}`, essential }));

const known = new Set(TOOLBAR_ITEMS.map(item => item.id));
const ids = new Map(TOOLBAR_ITEMS.map(item => [item.action, item.id]));
export const ESSENTIALS_HIDDEN = Object.freeze(TOOLBAR_ITEMS.filter(item => !item.essential).map(item => item.id).sort());
export const normalizeToolbarHidden = values => Array.isArray(values)
  ? [...new Set(values.filter(id => known.has(id)))].sort() : [];
export const toolbarItemVisible = (appearance, action) => !normalizeToolbarHidden(appearance?.toolbarHiddenItems).includes(ids.get(action));

// Earlier standalone builds used action names in a separate storage entry.
export function readToolbarVisibility(storage) {
  try {
    const saved = JSON.parse(storage?.getItem('notepad.toolbarVisibility') ?? 'null');
    if (!saved || typeof saved !== 'object') return {};
    const fromActions = actions => normalizeToolbarHidden(Array.isArray(actions) ? actions.map(action => ids.get(action)) : []);
    return {
      toolbarHiddenItems: saved.compact === true ? [...ESSENTIALS_HIDDEN] : fromActions(saved.hidden),
      toolbarHiddenBeforeCompact: Array.isArray(saved.previous) ? fromActions(saved.previous) : null,
      toolbarCompactTipSeen: saved.tipSeen === true,
    };
  } catch { return {}; }
}

export const toolbarIsCompact = appearance => {
  const hidden = normalizeToolbarHidden(appearance?.toolbarHiddenItems);
  return hidden.length === ESSENTIALS_HIDDEN.length && hidden.every((id, index) => id === ESSENTIALS_HIDDEN[index]);
};

export function toggleCompactToolbar(appearance) {
  return toolbarIsCompact(appearance)
    ? { toolbarHiddenItems: normalizeToolbarHidden(appearance.toolbarHiddenBeforeCompact),
      toolbarHiddenBeforeCompact: null, toolbarCompactTipSeen: true }
    : { toolbarHiddenItems: [...ESSENTIALS_HIDDEN],
      toolbarHiddenBeforeCompact: normalizeToolbarHidden(appearance.toolbarHiddenItems), toolbarCompactTipSeen: true };
}
