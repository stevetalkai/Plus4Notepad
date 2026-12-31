// 只关联创建时的模型。重读同一标签后，旧快照仍属于旧模型。
const stores = new WeakMap();

export function registerStreamedBlockStore(model, store) {
  if (store) stores.set(model, { store, version: model.getVersionId() });
}

// 保存和写草稿都可能跨越窗口关闭、丢弃标签或磁盘重读。
export async function withSnapshot(model, write) {
  const release = stores.get(model)?.store.retainSnapshot();
  try {
    return await write(model?.createSnapshot(false) ?? null);
  } finally {
    release?.();
  }
}

// The blocks reflect the normalized text at load time. Even a same-length
// edit or a subsequent save must use the live editor ranges instead.
export function originalBlockReader(model, version, length) {
  const original = stores.get(model);
  return original && version != null && original.version === version
    ? original.store.blockReader(length) : null;
}
