import { MenuId, MenuRegistry } from 'monaco-editor/esm/vs/platform/actions/common/actions.js';
import { ContextKeyExpr } from 'monaco-editor/esm/vs/platform/contextkey/common/contextkey.js';
import { t, subscribeLocale } from '../../i18n/zh-Hans.js';
import { TEXT_TRANSFORMS } from './applyTextTransform.js';
import { TEXT_TRANSFORM_GROUPS, TEXT_TRANSFORM_PREFIX, textTransformLabel } from './textTransformCatalog.js';

const submenus = new Map(TEXT_TRANSFORM_GROUPS.map(({ id }) => [id, new MenuId(`notepad.text-transform.${id}`)]));

export function installEditorTextTransformMenu(editor, onAction) {
  let active = true, registrations = [], generation = 0, unsubscribe, disposed;
  const clear = () => { registrations.forEach(item => item.dispose()); registrations = []; };
  const refresh = () => {
    if (!active) return;
    clear();
    const current = ++generation;
    const owningEditor = ContextKeyExpr.equals('editorId', editor.getId());
    TEXT_TRANSFORM_GROUPS.forEach(({ id, sections }, groupIndex) => {
      const submenu = submenus.get(id);
      registrations.push(MenuRegistry.appendMenuItem(MenuId.EditorContext, {
        title: t(`app.text_transform.group.${id}`), submenu,
        when: ContextKeyExpr.and(owningEditor, ContextKeyExpr.has('editorTextFocus')),
        group: '9_text_transform', order: groupIndex,
      }));
      sections.forEach((section, sectionIndex) => section.forEach((transform, index) => {
        const kind = TEXT_TRANSFORMS[transform].kind;
        // Opening a nested menu moves text focus away. Keep document/selection
        // conditions here; the parent menu is already scoped to the owning editor.
        const precondition = [kind === 'copy' ? '' : '!editorReadonly',
          ['selection', 'copy'].includes(kind) ? 'editorHasSelection' : ''].filter(Boolean).join(' && ');
        const commandId = `notepad.text-transform.${transform}`;
        const label = textTransformLabel(transform, t);
        registrations.push(editor.addAction({
          id: commandId, label, precondition,
          run: () => {
            const model = editor.getModel();
            if (!active || generation !== current || !model || model.isDisposed()) return;
            return onAction(`${TEXT_TRANSFORM_PREFIX}${transform}`);
          },
        }));
        registrations.push(MenuRegistry.appendMenuItem(submenu, {
          command: { id: `${editor.getId()}:${commandId}`, title: label,
            precondition: ContextKeyExpr.deserialize(precondition) },
          when: owningEditor, group: `section${sectionIndex}`, order: index,
        }));
      }));
    });
  };
  const cleanup = () => {
    if (!active) return;
    active = false; generation++;
    unsubscribe?.(); disposed?.dispose(); clear();
  };
  refresh(); unsubscribe = subscribeLocale(refresh); disposed = editor.onDidDispose?.(cleanup);
  return cleanup;
}
