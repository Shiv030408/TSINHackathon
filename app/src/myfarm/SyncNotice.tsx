import { useEffect, useMemo, useState } from 'react';

import { Toast } from '../components/form';
import { useLanguage } from '../i18n/LanguageContext';
import { setSyncNotice, useSyncNotice } from '../state/syncNotice';

const SHOW_MS = 4000;

/** Non-blocking toast when the background onboarding → server sync fails. */
export function SyncNotice() {
  const { t } = useLanguage();
  const kind = useSyncNotice();
  const [id, setId] = useState(0);

  useEffect(() => {
    if (!kind) return;
    setId(Date.now());
    const timer = setTimeout(() => setSyncNotice(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [kind]);

  const message =
    kind === 'failed' ? t.myFarm.syncFailed : kind === 'partial' ? t.myFarm.syncPartial : null;
  const toast = useMemo(
    () => (message ? { id, message, tone: 'error' as const } : null),
    [id, message],
  );
  return <Toast position="top" toast={toast} />;
}
