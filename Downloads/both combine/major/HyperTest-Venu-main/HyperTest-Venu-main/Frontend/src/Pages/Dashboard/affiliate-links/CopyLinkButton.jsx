import { useEffect, useRef, useState } from 'react';
import { savedAffiliateLinksStore } from '../services/savedAffiliateLinksStore';
import { AlertCircle, Check, Copy, Loader2 } from 'lucide-react';

const COPIED_RESET_MS = 2000;

export default function CopyLinkButton({
  linkState,
  productId = '',
  productName = 'product',
  userId = '',
  onEnsurePrepared,
  className = '',
  showManualFallback = true,
  showReason = true,
  iconSize = 18,
  buttonLabel = 'Copy Link',
  copyTextOverride = null,
}) {
  const resolvedUrl = linkState?.status === 'ready' && linkState?.url ? linkState.url : '';
  const contextKey = `${String(userId)}::${String(productId)}::${linkState?.variantId || ''}`;

  const [feedbackState, setFeedbackState] = useState({ key: contextKey, status: 'idle', fallbackText: '' });
  const [retrievingKey, setRetrievingKey] = useState('');
  const timerRef = useRef(null);
  const copyingRef = useRef(false);
  const mountedRef = useRef(true);
  const contextKeyRef = useRef(contextKey);

  const feedback = feedbackState.key === contextKey ? feedbackState.status : 'idle';
  const retrieving = retrievingKey === contextKey;
  const manualFallbackText = feedbackState.key === contextKey
    ? (feedbackState.fallbackText || resolvedUrl)
    : resolvedUrl;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    contextKeyRef.current = contextKey;
    copyingRef.current = false;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [contextKey]);

  const isPreparing = linkState?.status === 'preparing' || retrieving;
  const isIdle = linkState?.status === 'idle';
  const isUnavailable = !isPreparing && !isIdle && !resolvedUrl && !linkState?.canRetry;

  const handleCopy = async () => {
    if (copyingRef.current || isPreparing || isUnavailable) return;

    const activeContextKey = contextKey;
    copyingRef.current = true;
    setRetrievingKey(activeContextKey);
    let activeLinkState = linkState;
    let targetText = '';

    try {
      if (!resolvedUrl) {
        if (typeof onEnsurePrepared !== 'function') {
          return;
        }
        setRetrievingKey(activeContextKey);
        activeLinkState = await onEnsurePrepared();
        if (!mountedRef.current || contextKeyRef.current !== activeContextKey) return;
        if (activeLinkState?.status !== 'ready' || !activeLinkState?.url) {
          return;
        }
      }

      targetText = typeof copyTextOverride === 'function'
        ? copyTextOverride(activeLinkState)
        : activeLinkState.url;

      if (!targetText) {
        return;
      }

      if (
        typeof navigator === 'undefined'
        || !navigator.clipboard
        || typeof navigator.clipboard.writeText !== 'function'
      ) {
        throw new Error('Clipboard API unavailable.');
      }

      await navigator.clipboard.writeText(targetText);

      if (!mountedRef.current || contextKeyRef.current !== activeContextKey) return;

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setFeedbackState({ key: activeContextKey, status: 'copied', fallbackText: '' });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('zaylope:link-copied', { detail: { confirmed: Boolean(!activeLinkState.isDemo && activeLinkState.linkId) } }));
      }
      if (!activeLinkState.isDemo && activeLinkState.linkId) {
        void savedAffiliateLinksStore.recordLinkAction(activeLinkState.linkId, 'COPY').catch(() => {});
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (mountedRef.current && contextKeyRef.current === activeContextKey) {
          setFeedbackState({ key: activeContextKey, status: 'idle', fallbackText: '' });
        }
      }, COPIED_RESET_MS);
    } catch {
      if (!mountedRef.current || contextKeyRef.current !== activeContextKey) return;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setFeedbackState({
        key: activeContextKey,
        status: 'failed',
        fallbackText: targetText || resolvedUrl || '',
      });
    } finally {
      if (mountedRef.current) {
        setRetrievingKey(current => (current === activeContextKey ? '' : current));
      }
      if (contextKeyRef.current === activeContextKey) copyingRef.current = false;
    }
  };

  let label = linkState?.canRetry ? `Retry ${buttonLabel}` : buttonLabel;
  let Icon = Copy;
  let stateClass = '';

  if (isPreparing) {
    label = resolvedUrl ? 'Copying...' : linkState?.stage === 'membership' ? 'Checking...' : 'Preparing...';
    Icon = Loader2;
    stateClass = 'zp-copy-preparing';
  } else if (isUnavailable) {
    label = linkState?.errorCode === 'membership_missing' ? 'Membership ID unavailable'
      : linkState?.errorCode === 'membership_inactive' ? 'Membership inactive'
      : (linkState?.errorCode === 'membership_auth_required' || linkState?.status === 'unauthenticated') ? 'Sign in to share'
      : linkState?.errorCode === 'product_ineligible' ? 'Product sharing unavailable'
      : 'Try again later';
    Icon = AlertCircle;
    stateClass = 'zp-copy-unavailable';
  } else if (feedback === 'copied') {
    label = 'Copied!';
    Icon = Check;
    stateClass = 'zp-copy-copied';
  } else if (feedback === 'failed') {
    label = 'Retry Copy';
    Icon = AlertCircle;
    stateClass = 'zp-copy-failed';
  }

  const ariaLabel = isPreparing
    ? `Preparing affiliate link for ${productName}`
    : isUnavailable
      ? `Affiliate link unavailable for ${productName}`
      : feedback === 'copied'
        ? `Copied affiliate link for ${productName}`
        : feedback === 'failed'
          ? `Copy failed for ${productName}. Retry copying link`
          : `Copy affiliate link for ${productName}`;

  return (
    <div className={`zp-copy-wrap ${className}`.trim()}>
      <button
        type="button"
        className={`zp-copy-btn ${stateClass}`.trim()}
        onClick={handleCopy}
        disabled={isUnavailable || isPreparing}
        aria-busy={isPreparing}
        aria-label={ariaLabel}
        title={isUnavailable && linkState?.reason ? linkState.reason : undefined}
        data-copy-state={isPreparing ? 'preparing' : isUnavailable ? 'unavailable' : feedback}
      >
        <Icon size={iconSize} aria-hidden="true" className={isPreparing ? 'zp-spin' : undefined} />
        <span>{label}</span>
      </button>

      {showReason && linkState?.reason && !isPreparing && (
        <p className="zp-link-reason" role="status">{linkState.reason}</p>
      )}
      <span className="af-sr" role="status" aria-live="polite">
        {feedback === 'copied'
          ? `Link copied! ${productName} link copied to clipboard.`
          : feedback === 'failed'
            ? `Could not write ${productName} link to clipboard. Select and copy manually.`
            : ''}
      </span>

      {showManualFallback && feedback === 'failed' && manualFallbackText && (
        <div className="zp-manual-copy">
          <label className="zp-manual-copy-label">
            <span>Select and copy link manually</span>
            <input
              type="text"
              readOnly
              value={manualFallbackText}
              aria-label={`Manual copy URL for ${productName}`}
              onFocus={event => event.target.select()}
              onClick={event => event.target.select()}
            />
          </label>
        </div>
      )}
    </div>
  );
}
