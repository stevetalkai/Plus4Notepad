import { primaryStructuredPreviewEntry } from './previewTarget.js';

// An explicit choice belongs to this tab and its current file, never to the editor model.
export class StructuredPreviewController {
  constructor(session, findEntry = primaryStructuredPreviewEntry, autoShow = () => true) {
    this.session = session;
    this.findEntry = findEntry;
    this.autoShow = autoShow;
    this.listeners = new Set();
    this.overrides = new WeakMap();
    this.snapshot = { enabled: false, available: false, documentId: null };
  }
  subscribe = callback => { this.listeners.add(callback); return () => this.listeners.delete(callback); };
  getSnapshot = () => this.snapshot;
  connect = () => {
    if (this.disposed || this.removeSession) return;
    this.removeSession = this.session.subscribe(this.reconcile);
    this.reconcile();
  };
  reconcile = () => {
    if (this.disposed) return;
    const { session } = this;
    const entry = this.findEntry(session);
    const override = entry && this.overrides.get(entry);
    if (override && override.path !== entry.metadata.path) this.overrides.delete(entry);
    const enabled = !!entry && (entry.metadata.readOnlyInEditor || (this.overrides.get(entry)?.visible ?? this.autoShow(entry)));
    const next = { enabled, available: !!entry, documentId: entry ? session.activeId : null };
    if (Object.keys(next).every(key => Object.is(next[key], this.snapshot[key]))) return;
    this.snapshot = next;
    this.listeners.forEach(callback => callback());
  };
  setVisible(id, visible) {
    id ??= this.session.activeId;
    if (this.disposed) return false;
    const entry = this.findEntry(this.session, id);
    if (!entry || entry.metadata.readOnlyInEditor || entry.finishEditing?.() === false) return false;
    if (id !== this.session.activeId) this.session.activate(id);
    if (id !== this.session.activeId) return false;
    this.overrides.set(entry, { visible, path: entry.metadata.path });
    this.reconcile();
    return true;
  }
  toggle = (id = this.session.activeId) => this.setVisible(id, (id != null && id !== this.session.activeId) || !this.snapshot.enabled);
  open = (id = this.session.activeId) => this.setVisible(id, true);
  close = () => this.setVisible(this.session.activeId, false);
  dispose = () => {
    if (this.disposed) return;
    this.disposed = true;
    this.removeSession?.(); this.listeners.clear();
  };
}
