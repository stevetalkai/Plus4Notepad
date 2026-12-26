import { useEffect, useLayoutEffect, useState } from 'react';
import { t } from '../../i18n/zh-Hans.js';
import { memoryDescription } from './largeFileMemory.js';

export function useLargeFileConfirmation(session, show) {
  useLayoutEffect(() => {
    session.confirmLargeFile = async details => await show({
      type: 'confirm', title: t('app.streamed_document.confirm_title'),
      message: t('app.streamed_document.confirm_message', details),
    }) === 'ok';
    return () => { delete session.confirmLargeFile; };
  }, [session, show]);
}

export function DeferredFileNotice({ session, active, reportError }) {
  const [loading, setLoading] = useState(false);
  const id = active.id;
  async function load(automatic) {
    const entry = session.entries.get(id);
    if (!entry?.metadata.unloaded || entry.loadingFile || session.disposed) return;
    entry.loadingFile = true;
    setLoading(true);
    try {
      await session.reloadDiskDocument(id, {
        expectedRevision: active.revision, automatic,
        confirmedBytes: automatic ? undefined : active.streamBytes,
        requireCurrent() {
          if (session.disposed || session.entries.get(id) !== entry || (automatic && session.activeId !== id))
            throw { code: 'documentChanged' };
        },
      });
    } catch (error) {
      if (error.code !== 'largeFileDeferred' && !session.disposed && session.activeId === id && session.entries.get(id) === entry)
        reportError(error);
    } finally {
      entry.loadingFile = false;
      setLoading(false);
    }
  }

  useEffect(() => { void load(true); }, [session, id]);
  return <div className="disk-change-banner" role="status">
    <span>{loading ? t('app.streamed_document.loading') : t('app.streamed_unloaded.banner', memoryDescription(active))}</span>
    {!loading && <button type="button" onClick={() => load(false)}>{t('app.streamed_unloaded.load')}</button>}
  </div>;
}
