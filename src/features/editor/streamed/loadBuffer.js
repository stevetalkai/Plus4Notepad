import { createCompressionWorker, StreamedBlockStore } from './streamedBlockStore.js';
import { PieceTreeTextBufferBuilder } from 'monaco-editor/esm/vs/editor/common/model/pieceTreeTextBuffer/pieceTreeTextBufferBuilder.js';
import { createUTF8Reuse } from './streamedUTF8Reuse.js';
import { readStreamedText } from './streamedChunkReader.js';

// Keep ASCII ranges aligned with their pieces for repeat-open byte comparisons.
const PIECE_CHARS = 60 * 1024;

export async function loadBuffer(file, platform, preview) {
  const builder = new PieceTreeTextBufferBuilder();
  const totalBytes = file.draft?.bytes ?? file.streamBytes;
  const label = file.draft ? 'utf-8' : file.encoding;
  const reuse = createUTF8Reuse(builder, totalBytes, label);
  const store = new StreamedBlockStore(builder, createCompressionWorker(totalBytes));
  try {
    await readStreamedText({
      matchUTF8: reuse?.match,
      totalBytes, chunkBytes: 32 * PIECE_CHARS,
      // Small decoded pieces fit 16-bit line offsets and keep the viewport cache bounded.
      minTextChunkChars: PIECE_CHARS, maxTextChunkChars: PIECE_CHARS,
      encodingLabel: ({ 'latin-1': 'iso-8859-1', 'windows-949': 'euc-kr', 'shift-jis': 'shift_jis' })[label] ?? label,
      async fetchRange(start, end) {
        const range = { offset: start, length: end - start + 1 };
        const data = file.draft ? await platform.readDraftRange({ token: file.draft.token, ...range })
          : await platform.readDocumentRange({ id: file.id, version: file.version, ticket: file.ticket ?? null, ...range });
        const bytes = new Uint8Array(data);
        if (bytes.length !== range.length) throw { code: 'documentChanged' };
        // Each native range response owns its buffer, independent of the compressed blocks.
        return { bytes, total: totalBytes, release: () => bytes.buffer.transfer?.(0) };
      },
      onProgress: preview?.onProgress,
      onText(text) {
        if (text.includes('\0') && !label.startsWith('utf-16')) throw { code: 'binary' };
        if (label === 'ascii' && /[^\x00-\x7f]/.test(text)) throw { code: 'encoding' };
        preview?.onText(text);
        store.accept(text);
      },
    });
    const factory = store.finish();
    reuse?.remember();
    // The builder already counted newlines across piece boundaries before normalization.
    const { cr, lf, crlf } = builder;
    const eol = !totalBytes ? 'LF' : crlf >= lf && crlf >= cr ? 'CRLF' : cr > lf ? 'CR' : 'LF';
    return { ...file, text: '', factory, eol: file.eol ?? eol };
  } catch (error) {
    store.dispose();
    throw error;
  }
}
