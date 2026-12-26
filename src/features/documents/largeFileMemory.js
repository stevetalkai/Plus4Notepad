const GiB = 1024 ** 3;

export function requiresConfirmation(bytes, openBytes, physicalBytes) {
  return bytes > GiB || (physicalBytes > 0 && openBytes + bytes > physicalBytes / 4);
}

export function memoryDescription({ name, streamBytes }) {
  const format = bytes => bytes >= GiB ? (bytes / GiB).toFixed(2) + ' GiB' : (bytes / 1024 ** 2).toFixed(1) + ' MiB';
  return { name, size: format(streamBytes), memory: format(streamBytes * 3) };
}

export async function memoryLimit(session) {
  session.physicalBytes ??= Promise.resolve().then(() => session.platform.physicalMemoryBytes?.()).catch(() => null);
  return session.physicalBytes;
}

// Reserve while preparing so two overlapping opens cannot both see the same budget.
export async function withMemoryReservation(session, file, load, { automatic = false, confirmedBytes } = {}) {
  if (file.streamBytes == null || file.draft) return load();
  const bytes = file.streamBytes;
  const memory = await memoryLimit(session);
  let open = session.reservedBytes ?? 0;
  for (const { metadata } of session.entries.values()) {
    if (metadata.streamed && !metadata.unloaded) open += metadata.streamBytes ?? 0;
  }
  session.reservedBytes = (session.reservedBytes ?? 0) + bytes;
  try {
    if (requiresConfirmation(bytes, open, memory) && !(confirmedBytes >= bytes)) {
      if (automatic || !await session.confirmLargeFile?.(memoryDescription(file))) throw { code: 'largeFileDeferred' };
    }
    if (session.disposed) throw { code: 'documentChanged' };
    return await load();
  } finally {
    session.reservedBytes -= bytes;
  }
}

export function canDefer(file) {
  return file.path && file.streamBytes != null && !file.draft && !file.restoreDirty && !file.readOnlyInEditor;
}
