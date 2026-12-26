import { DocumentSession } from './DocumentSession.js';
import { SessionPersistence } from './SessionPersistence.js';

export function createDocumentResources({ createBuffer, platform }) {
  const session = new DocumentSession({ createBuffer, platform, restoring: true });
  session.newDocument({ welcome: true });
  const persistence = new SessionPersistence(session);
  session.flushRecovery = persistence.flush;
  let started = false;
  return {
    session, persistence,
    start() {
      if (started || session.disposed) return;
      started = true;
      session.restoreOpenTabs().then(() => { if (!session.disposed) persistence.start(); });
      session.refreshRecent();
    },
    dispose() { persistence.dispose(); session.dispose(); },
  };
}
