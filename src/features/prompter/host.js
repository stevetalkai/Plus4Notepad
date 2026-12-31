import { invoke } from '@tauri-apps/api/core';
import { getLocale, t } from '../../i18n/zh-Hans.js';
import { prompterText } from './prompterText.js';

export async function showPrompter(id, editor, notify) {
  const title = t('app.prompter_title');
  if (id === 'prompter-unlock') return invoke('open_prompter', { script: null, title });
  const source = id === 'prompter-cursor' ? 'cursor' : id === 'prompter-selection' ? 'selection' : 'auto';
  const result = prompterText(editor, source);
  if (!result.text?.trim()) {
    await invoke('open_prompter', { script: null, title });
    return notify(result.error === 'limit' ? 'app.prompter_limit' : 'app.prompter_empty', {}, 'info');
  }
  return invoke('open_prompter', { title, script: {
    text: result.text, wholeDocument: !!result.wholeDocument, locale: getLocale(),
  } });
}
