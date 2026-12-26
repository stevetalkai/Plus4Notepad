import { shortcutComposing, shortcutKey } from '../../platform/shortcutEvent.js';

export function scriptWindowFileShortcut(event, platform = '') {
  if (event.defaultPrevented || shortcutComposing(event) || event.altKey) return null;
  const mac = /Mac/.test(platform);
  if (mac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey) return null;
  const key = shortcutKey(event);
  return key === 's' ? event.shiftKey ? 'save-as' : 'save' : key === 'w' && !event.shiftKey ? 'close' : null;
}

// Both native menus and keys arriving in the webview stay in this window.
// Client actions wait behind outstanding source acknowledgements.
export async function runScriptWindowFileCommand({ id, client, root }) {
  if (!['save', 'save-as', 'close'].includes(id)) return false;
  const state = client.getSnapshot().state, panel = state?.panel;
  if (!panel) return true;
  if (id === 'close') {
    if (state.saveCopy?.open) await client.action('closeSaveCopy');
    else if (state.packages?.open) await client.action('closePackage');
    else if (state.demo?.open) await client.action('demo.close');
    else if (!root?.querySelector('dialog[open]')) await client.action('closePanel');
  } else if (!root?.querySelector('dialog[open]') && !state.saveCopy?.open && !state.packages?.open && !state.demo?.open
    && panel.library?.ready && panel.library?.writable && !panel.library?.saving
    && panel.selectedId && !panel.busy && !panel.packages?.busy && !panel.share?.busy && !panel.demoProtected) {
    await client.selectedAction(panel.selectedId, 'openSaveCopy');
  }
  return true;
}
