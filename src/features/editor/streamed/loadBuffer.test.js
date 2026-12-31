import test from 'node:test';
import assert from 'node:assert/strict';
import { draftContents } from '../../documents/draftContents.js';
import { registerStreamedBlockStore } from './blockRegistry.js';
import { loadBuffer } from './loadBuffer.js';
import { saveBuffer, snapshotText } from './saveBuffer.js';

async function open(source, draft = false) {
  const input = new TextEncoder().encode(source);
  const responses = [];
  async function read({ offset, length }) {
    const response = input.slice(offset, offset + length).buffer;
    responses.push(response);
    return response;
  }
  const file = { encoding: 'utf-8', streamed: true, revision: 0, streamBytes: input.length };
  if (draft) file.draft = { token: 'draft', bytes: input.length };
  const { factory, eol } = await loadBuffer(file, draft ? { readDraftRange: read } : { readDocumentRange: read });
  if (typeof ArrayBuffer.prototype.transfer === 'function') assert.ok(responses.every(b => b.byteLength === 0));
  const { textBuffer: buffer, disposable } = factory.create(1);
  buffer.getVersionId = () => 1;
  const store = factory.blockStore;
  registerStreamedBlockStore(buffer, store);
  const blocks = [...store.builder.chunks];
  return { entry: { buffer, metadata: { ...file, dirty: true, eol } }, blocks, store, close: () => disposable.dispose() };
}

test('磁盘及草稿按原换行保存，分段边界上的 CRLF、多字节字符和正文中的 BOM 保持完整', async () => {
  const source = 'x'.repeat(524287) + '\r\n' + '行😀\r\n'.repeat(195000) + '\uFEFF结尾';
  for (const draft of [false, true]) {
    const { entry, blocks, close } = await open(source, draft);
    assert.equal(entry.metadata.eol, 'CRLF');
    assert.equal([...snapshotText(entry.buffer.createSnapshot(false), 'CRLF')].join(''), source);
    close();
    assert.ok(blocks.every(block => block.bytes === null && block.lineStarts === null));
  }
});

test('保存与草稿同时写入时关闭模型，最后一个快照完成才释放块', async () => {
  const source = 'abcdef0123456789\n'.repeat(150000) + '完😀';
  const { entry, blocks, close, store } = await open(source);
  const saved = [], draft = [];
  let proceed;
  const gate = new Promise(resolve => { proceed = resolve; });
  const platform = {
    beginStreamSave: async () => 'save',
    appendStreamSave: async ({ text }) => saved.push(text),
    finishStreamSave: async ({ commit }) => commit,
    beginDraft: async () => { await gate; return 'draft'; },
    appendDraft: async ({ text }) => draft.push(text),
    finishDraft: async () => 'draft',
  };
  const saving = saveBuffer(platform, { encoding: 'utf-8' }, entry);
  const writing = draftContents({ platform }, entry);
  close();
  assert.ok(await saving);
  assert.equal(saved.join(''), source);
  assert.ok(blocks.every(block => block.bytes));
  proceed();
  await writing;
  assert.equal(draft.join(''), source);
  assert.equal(store.cache.size, 0);
  assert.ok(blocks.every(block => block.bytes === null));
});

test('取消、无法开始或写入失败均释放已关闭模型，失败的草稿可重试', async () => {
  for (const reason of ['cancel', 'begin', 'write', 'draft']) {
    const { entry, close, blocks } = await open('a\n'.repeat(3000));
    const platform = {
      async beginStreamSave() {
        if (reason === 'begin') throw Error('failed');
        return reason === 'cancel' ? null : 'save';
      },
      async appendStreamSave() { throw Error('failed'); },
      async finishStreamSave({ commit }) { assert.equal(commit, false); },
      async beginDraft() { throw Error('failed'); },
    };
    const result = reason === 'draft' ? draftContents({ platform }, entry) : saveBuffer(platform, {}, entry);
    close();
    if (reason === 'cancel') assert.equal(await result, null);
    else await assert.rejects(result, /failed/);
    if (reason === 'draft') assert.equal(entry.draftCache, null);
    assert.ok(blocks.every(block => block.bytes === null));
  }
});
