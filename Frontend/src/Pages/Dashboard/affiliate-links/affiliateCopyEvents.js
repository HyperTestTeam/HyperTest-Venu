let copyNoticeSequence = 0;

export function reportAffiliateCopySuccess({
  linkState,
  isAffiliateLinkCopy = true,
  notifyGlobal = true,
  dispatchEvent,
  recordLinkAction,
} = {}) {
  if (!isAffiliateLinkCopy || !linkState) return;

  const noticeId = `${Date.now()}-${++copyNoticeSequence}`;
  if (notifyGlobal) {
    dispatchEvent?.('zaylope:link-copied', {
      id: noticeId,
      confirmed: false,
      isDemo: Boolean(linkState.isDemo),
    });
  }

  if (!linkState.isDemo && linkState.linkId && typeof recordLinkAction === 'function') {
    void recordLinkAction(linkState.linkId, 'COPY').then(result => {
      if (notifyGlobal && result?.ok) {
        dispatchEvent?.('zaylope:link-copy-persisted', { id: noticeId });
      }
    });
  }
}
