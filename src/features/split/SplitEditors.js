import { resolveEditorTarget } from './editorTarget.js';
import { EDITOR_ROLES, groupRole, roleNumber, roleDocumentId, roleEditor } from './editorGroups.js';
import { normalizeEditorLayout, groupCountForLayout, layoutShowingGroup, editorGroupPairs } from './splitLayout.js';
import { captureEditorGroups, normalizeRecoveredGroups } from './editorGroupRecovery.js';

// Editors own views; DocumentSession owns text, undo history and model disposal.
export class SplitEditors {
  constructor(session) {
    this.session = session;
    this.primaryEditor = { current: null };
    this.secondaryEditor = { current: null };
    this.tertiaryEditor = { current: null };
    this.quaternaryEditor = { current: null };
    this.secondaryId = null;
    this.tertiaryId = null;
    this.quaternaryId = null;
    this.layout = 'single';
    this.createdRoles = new Set(['primary']);
    this.primaryId = session.activeId;
    this.created = false;
    this.focusedRole = 'primary';
    this.focusRequest = 1;
    this.pendingFocus = 'primary';
    this.pendingNavigation = null;
    this.listeners = new Set();
    this.disposed = false;
    this.changing = false;
    this.snapshot = this.makeSnapshot();
  }

  makeSnapshot() {
    return { primaryId: this.session.activeId, secondaryId: this.secondaryId,
      tertiaryId: this.tertiaryId, quaternaryId: this.quaternaryId, layout: this.layout,
      createdRoles: [...this.createdRoles], created: this.created,
      focusedRole: this.focusedRole, focusRequest: this.focusRequest };
  }

  publish() {
    this.snapshot = this.makeSnapshot();
    this.listeners.forEach((listener) => listener());
    if (this.session.recoveryReady && !this.session.restoring && !this.session.disposed) {
      const groups = captureEditorGroups(this);
      if (JSON.stringify(groups) !== JSON.stringify(this.session.editorGroups)) {
        this.session.editorGroups = groups;
        this.session.publish();
      }
    }
  }

  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  connect = () => {
    if (this.disposed || this.disconnectSession || this.session.disposed) return;
    this.disconnectSession = this.session.subscribe(this.sessionChanged);
    this.disconnectRemoval = this.session.subscribeBeforeRemove(this.beforeRemove);
    this.disconnectAutomaticClose = this.session.subscribeAutomaticCloseGuard?.(id =>
      !this.visibleRoles().slice(1).some(role => this.documentId(role) === id));
    this.sessionChanged();
  };

  disconnect = () => {
    this.disconnectSession?.();
    this.disconnectRemoval?.();
    this.disconnectAutomaticClose?.();
    this.disconnectSession = null;
    this.disconnectRemoval = null;
    this.disconnectAutomaticClose = null;
  };

  sessionChanged = () => {
    if (this.disposed) return;
    if (!this.session.restoring && this.session.pendingEditorGroups) {
      const groups = normalizeRecoveredGroups(this.session.pendingEditorGroups, this.session);
      this.session.pendingEditorGroups = null;
      if (groups) {
        this.layout = groups.layout;
        for (const [index, role] of EDITOR_ROLES.slice(1).entries()) this[`${role}Id`] = groups.documentIds[index];
        this.createdRoles = new Set(this.visibleRoles());
        this.created = this.createdRoles.has('secondary');
        this.primaryId = this.session.activeId;
        this.requestFocus(groupRole(groups.focusedGroup));
        this.publish();
        return;
      }
    }
    const changedPrimary = this.primaryId !== this.session.activeId;
    this.primaryId = this.session.activeId;
    if (this.pendingNavigation && this.pendingNavigation.documentId !== this.primaryId) this.pendingNavigation = null;
    for (const role of EDITOR_ROLES.slice(1)) {
      if (this[`${role}Id`] && !this.session.entries.has(this[`${role}Id`])) this.close(roleNumber(role));
    }
    if (changedPrimary && !this.changing) {
      this.requestFocus('primary');
      this.publish();
    }
  };

  onReady = (role, instance, previousInstance) => {
    const reference = this.reference(role);
    if (!reference || this.disposed || reference.current === instance) return false;
    if (!instance && reference.current !== previousInstance) return false;
    reference.current = instance;
    this.publish();
    return true;
  };

  onFocus = (role) => {
    if (this.disposed || this.session.disposed || this.session.restoring) return false;
    const id = this.documentId(role);
    const reference = this.reference(role);
    if (!reference || !id || reference.current?.getModel() !== this.session.getBuffer(id)) return false;
    if (this.focusedRole !== role) { this.focusedRole = role; this.publish(); }
    return true;
  };

  reference(role) {
    return EDITOR_ROLES.includes(role) ? roleEditor(this, role) : null;
  }

  documentId(role) { return roleDocumentId(this, role); }

  visibleRoles() { return EDITOR_ROLES.slice(0, groupCountForLayout(this.layout)); }

  editable(id) {
    const entry = this.session.entries.get(id);
    return !this.disposed && !this.session.disposed && !this.session.restoring
      && this.session.automaticTabCloseDocumentId !== id
      && !!entry && !entry.metadata.readOnlyInEditor && !entry.buffer.isDisposed?.();
  }

  requestFocus(role) {
    this.focusedRole = role;
    this.pendingFocus = role;
    this.focusRequest += 1;
  }

  focus = (role = this.focusedRole) => {
    if (this.disposed || this.session.disposed || !this.reference(role)) return false;
    if (!this.visibleRoles().includes(role) || !this.documentId(role)) role = 'primary';
    this.requestFocus(role);
    this.publish();
    this.flushFocus();
    return true;
  };

  flushFocus = () => {
    if (!this.pendingFocus || this.disposed || this.session.disposed || this.session.restoring) return false;
    const role = this.pendingFocus;
    const id = this.documentId(role);
    const model = this.session.getBuffer(id);
    const instance = this.reference(role)?.current;
    if (!model || model.isDisposed?.() || instance?.getModel() !== model) return false;
    const navigation = this.pendingNavigation;
    if (navigation && navigation.documentId === id && navigation.model === model && role === 'primary') {
      if (navigation.range?.isCurrent && !navigation.range.isCurrent()) {
        this.pendingNavigation = null; this.pendingFocus = null; return false;
      }
      const line = Math.max(1, Math.min(navigation.line, model.getLineCount()));
      if (navigation.range) {
        const stillCurrent = () => !this.disposed && !this.session.disposed && this.session.activeId === id
          && this.session.getBuffer(id) === model && instance.getModel() === model
          && (!navigation.range.isCurrent || navigation.range.isCurrent());
        const abandon = () => { this.pendingNavigation = null; this.pendingFocus = null; return false; };
        const maximum = model.getLineMaxColumn(line);
        const startColumn = Math.min(maximum, Math.max(1, navigation.range.startColumn));
        const endColumn = Math.min(maximum, Math.max(startColumn, navigation.range.endColumn));
        const selection = { startLineNumber: line, startColumn, endLineNumber: line, endColumn };
        instance.setSelection(selection);
        if (!stillCurrent()) return abandon();
        instance.revealRangeInCenter(selection);
        if (!stillCurrent()) return abandon();
        navigation.range.onReveal?.(instance, model, selection);
        if (!stillCurrent()) return abandon();
      } else {
        instance.setPosition({ lineNumber: line, column: 1 });
        instance.revealLineInCenter(line);
      }
      this.pendingNavigation = null;
    }
    this.pendingFocus = null;
    instance.focus();
    return true;
  };

  navigatePrimary = (documentId, line, range) => {
    const model = this.session.getBuffer(documentId);
    if (this.disposed || this.session.disposed || this.session.activeId !== documentId
      || !model || model.isDisposed?.() || !Number.isInteger(line)) return false;
    if (range && (!Number.isInteger(range.startColumn) || !Number.isInteger(range.endColumn)
      || range.endColumn < range.startColumn || range.isCurrent && !range.isCurrent())) return false;
    this.pendingNavigation = { documentId, model, line, ...(range ? { range: { ...range } } : {}) };
    this.requestFocus('primary');
    this.publish();
    return true;
  };

  setLayout = (value) => {
    if (this.disposed || this.session.disposed || this.session.restoring) return false;
    const next = normalizeEditorLayout(value);
    if (next === this.layout) return false;
    this.layout = next;
    const count = groupCountForLayout(next);
    EDITOR_ROLES.slice(1).forEach((role, index) => {
      if (index + 1 >= count) {
        this.detach(this.reference(role).current);
        this[`${role}Id`] = null;
      } else this.createdRoles.add(role);
    });
    this.created = this.createdRoles.has('secondary');
    if (!this.visibleRoles().includes(this.focusedRole)) this.requestFocus('primary');
    this.publish();
    return true;
  };

  open = (id, group = 2) => {
    const role = groupRole(group);
    if (!role) return false;
    if (role === 'primary') {
      const model = this.session.getBuffer(id);
      if (this.disposed || this.session.disposed || this.session.restoring || !model || model.isDisposed?.()
        || this.session.automaticTabCloseDocumentId === id) return false;
      this.session.activate(id); this.focus('primary'); return true;
    }
    if (!this.editable(id)) return false;
    this.setLayout(layoutShowingGroup(this.layout, group));
    if (this.documentId(role) !== id) this.detach(this.reference(role).current);
    this[`${role}Id`] = id;
    this.createdRoles.add(role);
    this.created = true;
    this.requestFocus(role);
    this.publish();
    return true;
  };

  openNext = () => {
    const role = this.focusedRole;
    const id = this.documentId(role);
    const count = Math.max(2, groupCountForLayout(this.layout));
    return this.open(id, roleNumber(role) % count + 1);
  };

  close = (group) => {
    if (group === undefined) {
      if (this.layout === 'single') return false;
      return this.setLayout('single');
    }
    const role = groupRole(group);
    if (!role || role === 'primary' || !this.documentId(role)) return false;
    this.detach(this.reference(role).current);
    this[`${role}Id`] = null;
    if (this.focusedRole === role || this.pendingFocus === role) this.requestFocus('primary');
    if (EDITOR_ROLES.slice(1).every(role => !this.documentId(role))) this.setLayout('single');
    this.publish();
    return true;
  };

  pair = (first, second) => {
    if (this.disposed || this.session.disposed || this.session.restoring
      || !editorGroupPairs(this.layout).some(pair => pair.first === first && pair.second === second)) return null;
    const firstRole = groupRole(first), secondRole = groupRole(second);
    const firstId = this.documentId(firstRole), secondId = this.documentId(secondRole);
    if (![firstId, secondId].every(id => {
      const entry = this.session.entries.get(id);
      return entry && !entry.buffer.isDisposed?.() && this.session.automaticTabCloseDocumentId !== id;
    })) return null;
    return { firstRole, secondRole, firstId, secondId };
  };

  swap = () => this.swapPair(1, 2);

  swapPair = (first, second) => {
    const pair = this.pair(first, second);
    if (!pair || !this.editable(pair.firstId) || !this.editable(pair.secondId)) return false;
    const { firstRole, secondRole, firstId, secondId } = pair;
    if (firstId !== secondId) {
      this.changing = true;
      try {
        if (firstRole === 'primary') this.session.activate(secondId);
        else this[`${firstRole}Id`] = secondId;
        this[`${secondRole}Id`] = firstId;
      }
      finally { this.changing = false; }
    }
    this.requestFocus(firstRole === 'primary' ? 'primary' : this.focusedRole);
    this.publish();
    return true;
  };

  detach(instance, model = instance?.getModel(), forget = false) {
    if (!instance || !model) return;
    if (instance.detachDocument) instance.detachDocument(model, { forget });
    else {
      if (instance.getModel() === model) instance.setModel(null);
      if (forget) instance.forgetDocumentView?.(model);
    }
  }

  beforeRemove = (id) => {
    if (this.pendingNavigation?.documentId === id) this.pendingNavigation = null;
    const model = this.session.getBuffer(id);
    for (const role of EDITOR_ROLES) {
      this.detach(this.reference(role).current, model, true);
      if (role !== 'primary' && this.documentId(role) === id) this.close(roleNumber(role));
    }
  };

  resolveTarget = (explicitId) => resolveEditorTarget(this, explicitId);

  dispose = () => {
    if (this.disposed) return;
    this.disconnect();
    for (const role of EDITOR_ROLES) {
      this.detach(this.reference(role).current);
      this.reference(role).current = null;
      if (role !== 'primary') this[`${role}Id`] = null;
    }
    this.pendingFocus = null;
    this.pendingNavigation = null;
    this.disposed = true;
    this.listeners.clear();
  };
}
