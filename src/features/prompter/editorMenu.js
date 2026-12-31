import { t, subscribeLocale } from '../../i18n/zh-Hans.js';

export function installPrompterMenu(editor, onAction) {
  let actions = [];
  function reset() {
    actions.forEach(action => action.dispose());
    actions = ['selection', 'cursor'].map((source, index) => editor.addAction({
      id: 'notepad.prompter-' + source, label: t(`app.prompter_${source}`),
      precondition: index === 0 ? 'editorHasSelection' : 'editorTextFocus',
      contextMenuGroupId: '9_select_prompter', contextMenuOrder: 1 + index,
      run: () => onAction('prompter-' + source),
    }));
  }
  reset();
  const unsubscribe = subscribeLocale(reset);
  return () => { unsubscribe(); actions.forEach(action => action.dispose()); };
}
