import { PieceTreeTextBufferBuilder } from "monaco-editor/esm/vs/editor/common/model/pieceTreeTextBuffer/pieceTreeTextBufferBuilder.js";

// Avoid the temporary, per-line JavaScript array for an entire million-line
// string. Pieces smaller than 65536 characters can use 16-bit line offsets.
// Monaco's builder joins split CRLFs and surrogate pairs at chunk boundaries.
const PIECE_SIZE = 60 * 1024;

export function csvModelInput(text, fileName) {
  if (!text || text.length < 1024 * 1024 || !/\.(csv|tsv)$/i.test(fileName || "")) return text;
  const builder = new PieceTreeTextBufferBuilder();
  for (let offset = 0; offset < text.length; offset += PIECE_SIZE) {
    builder.acceptChunk(text.slice(offset, offset + PIECE_SIZE));
  }
  return builder.finish();
}
