import { resolveDrafts, usesDraftFile } from './draftContents.js';
import { captureOpenTabs } from './sessionRecovery.js';
import { captureDraftKeys } from './liveDraftCapture.js';

function signature(session) {
  return JSON.stringify([session.activeId, session.editorGroups, session.comparisonVersion, ...[...session.entries.values()].map(({ metadata: m }) =>
    [m.id, m.revision, m.path, m.name, m.pinned, m.eol, m.encoding, m.welcome, m.version, m.dirty])]);
}

// Serialize writes so a slow older response cannot overwrite a newer record.
export class SessionPersistence {
  constructor(session, delay = 500) {
    this.session = session;
    this.delay = delay;
    this.queue = Promise.resolve();
    this.timer = null;
    this.lastSignature = null;
    this.disposed = false;
    this.fileDrafts = new Map();
  }

  start() {
    this.unsubscribe = this.session.subscribe(() => this.schedule());
    this.schedule();
  }

  schedule() {
    if (this.disposed || !this.session.recoveryReady) return;
    const current = signature(this.session);
    if (current === this.lastSignature) return;
    this.lastSignature = current;
    clearTimeout(this.timer);
    const largeDraft = [...this.session.entries.values()].some(entry => entry.metadata.dirty && usesDraftFile(entry));
    this.timer = setTimeout(() => { this.timer = null; this.write(); }, largeDraft ? Math.max(3000, this.delay) : this.delay);
  }

  write() {
    if (this.disposed || !this.session.recoveryReady) return this.queue;
    const comparisonState = this.session.comparisonRecovery;
    const request = captureOpenTabs(this.session, { fileDrafts: this.fileDrafts, comparisonState: this.comparisonState });
    const keys = captureDraftKeys(this.session);
    this.queue = this.queue.then(async () => {
      try {
        const ready = resolveDrafts(request);
        await this.session.platform.saveOpenTabs(ready?.then ? await ready : ready);
        this.fileDrafts = keys;
        this.comparisonState = comparisonState;
        this.session.persistenceWarning = null;
      } catch (error) {
        this.session.persistenceWarning = error?.detail ?? error?.message ?? error?.code ?? String(error);
      }
      if (!this.disposed) this.session.publish();
    });
    return this.queue;
  }

  flush = () => {
    clearTimeout(this.timer);
    this.timer = null;
    this.lastSignature = signature(this.session);
    return this.write();
  };

  dispose() {
    this.disposed = true;
    this.unsubscribe?.();
    clearTimeout(this.timer);
  }
}
