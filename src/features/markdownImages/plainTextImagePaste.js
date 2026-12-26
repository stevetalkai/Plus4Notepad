import { captureImageTarget, imageTargetCurrent, plainTextImageTarget } from './imageEditorTarget.js';

export async function pasteClipboardImage(owner, { editor } = {}) {
  const target = captureImageTarget(owner.session, owner.split, { editor, allowPlainText: true });
  if (!target || !owner.available() || typeof owner.platform.readMarkdownClipboardImage !== 'function') return false;
  const plain = plainTextImageTarget(target);
  if (plain) {
    // Excel and web pages can publish both text and an image. Keep text paste.
    try { if ((await owner.platform.readClipboardText())?.text) return false; }
    catch { return false; }
  }
  return owner.run(async () => {
    let result;
    try {
      result = await owner.platform.readMarkdownClipboardImage({ documentId: target.documentId, saved: !plain && !!target.path });
    } catch { return false; }
    if (!result || result.kind === 'none') return false;
    try {
      if (plain) {
        if (target.path || await owner.show({ type: 'confirm',
          title: owner.translate('app.paste_image_convert_markdown_title'),
          message: owner.translate('app.paste_image_convert_markdown_message'),
          approveLabel: owner.translate('app.paste_image_convert_markdown_button') }) !== 'ok') {
          owner.warn('app.paste_image_plain_text_unsupported'); return true;
        }
        if (owner.disposed || !imageTargetCurrent(target, owner.session, owner.split, { allowPlainText: true })) return true;
        const name = (target.entry.metadata.name || 'Untitled').replace(/\.[^.]+$/, '') + '.md';
        if (!await owner.session.save(target.documentId, { saveAs: true, suggestedName: name })) return true;
        if (owner.disposed || !imageTargetCurrent(target, owner.session, owner.split, { allowPlainText: true, checkPath: false })) return true;
        // Only a successful Markdown destination changes the document's format.
        if (!/\.(?:md|markdown|mdx)$/iu.test(target.entry.metadata.path ?? '')) {
          owner.warn('app.paste_image_plain_text_unsupported'); return true;
        }
        owner.setMarkdownLanguage(target);
        const converted = captureImageTarget(owner.session, owner.split, { editor: target.editor });
        if (!converted || converted.documentId !== target.documentId) return true;
        owner.onConverted(converted);
        result = await owner.platform.readMarkdownClipboardImage({ documentId: target.documentId, saved: true });
        if (!result || result.kind === 'none') return true;
        await owner.accept(converted, result);
      } else if (result.kind === 'unsaved') owner.warn('app.no_file_path_document_not_saved');
      else await owner.accept(target, result);
    } catch (error) { owner.fail(error); }
    return true;
  });
}
