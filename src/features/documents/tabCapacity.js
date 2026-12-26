export const MAX_TABS = 100;

export function canAutomaticallyClose(session, id, protectedDocumentIds = []) {
  const protectedIds = protectedDocumentIds instanceof Set ? protectedDocumentIds : new Set(protectedDocumentIds);
  if (protectedIds.has(id)) return false;
  for (const guard of session.automaticCloseGuards ?? []) if (!guard(id)) return false;
  return true;
}

function closable(session, entry, protectedIds) {
  const { id, dirty, pinned, saving } = entry.metadata;
  if (!canAutomaticallyClose(session, id, protectedIds)) return false;
  return !dirty && !pinned && !saving && !session.saves.has(id) && !session.diskReads.has(id);
}

// Use tab order, as main's evictOldestNonDirtyDocument does. Never discard a
// changed/fixed tab, and finish annotation persistence before releasing a file.
export async function makeTabRoom(session, protectedDocumentIds = []) {
  const protectedIds = new Set(protectedDocumentIds);
  while (session.entries.size >= MAX_TABS) {
    if (session.disposed) throw { code: 'documentChanged' };
    if (session.automaticTabClose) {
      await session.automaticTabClose;
      continue;
    }
    const candidate = [...session.entries.values()].find(entry => closable(session, entry, protectedIds));
    if (!candidate) throw { code: 'tabLimit' };
    // Once native release begins a newly opened group must not adopt that ID.
    // Existing guards are still checked after persistence and before release.
    session.automaticTabCloseDocumentId = candidate.metadata.id;
    let closing;
    try {
      closing = session.close(candidate.metadata.id, async () => 'cancel',
        () => session.flushBeforeAutomaticClose?.(), () => closable(session, candidate, protectedIds));
      session.automaticTabClose = closing;
      await closing;
    } finally {
      if (session.automaticTabClose === closing) session.automaticTabClose = null;
      if (session.automaticTabCloseDocumentId === candidate.metadata.id) session.automaticTabCloseDocumentId = null;
    }
  }
}
