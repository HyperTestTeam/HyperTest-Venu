import { useEffect } from 'react';

export default function useCopyLinkNotice(notify) {
  useEffect(() => {
    const copied = event => notify({
      kind: 'link-copied',
      id: event.detail?.id || `${Date.now()}`,
      confirmed: event.detail?.confirmed === true,
      isDemo: event.detail?.isDemo === true,
    });
    const persisted = event => {
      const noticeId = event.detail?.id;
      if (!noticeId) return;
      notify(current => current?.kind === 'link-copied' && current.id === noticeId
        ? { ...current, confirmed: true }
        : current);
    };
    window.addEventListener('zaylope:link-copied', copied);
    window.addEventListener('zaylope:link-copy-persisted', persisted);
    return () => {
      window.removeEventListener('zaylope:link-copied', copied);
      window.removeEventListener('zaylope:link-copy-persisted', persisted);
    };
  }, [notify]);
}
