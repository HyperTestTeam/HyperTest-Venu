import { useEffect } from 'react';

export default function useCopyLinkNotice(notify) {
  useEffect(() => {
    const copied = event => notify({ kind: 'link-copied', confirmed: event.detail?.confirmed === true });
    window.addEventListener('zaylope:link-copied', copied);
    return () => window.removeEventListener('zaylope:link-copied', copied);
  }, [notify]);
}
