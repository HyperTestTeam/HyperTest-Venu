import { useEffect, useRef, useState } from 'react';
import { MotionArtwork } from '../../../Components/Loading/LoadingFeedback';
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
  onFeedbackChange = null,
  notifyGlobal = true,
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
  const cachedFallbackText = feedbackState.key === contextKey ? feedbackState.fallbackText : '';
  const manualFallbackText = cachedFallbackText || resolvedUrl;
  const effectiveFeedback = feedback === 'prepare-failed' && resolvedUrl ? 'idle' : feedback;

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
  const isUnavailable = !isPreparing && !isIdle && !resolvedUrl && !cachedFallbackText && !linkState?.canRetry;

  const handleCopy = async () => {
    if (copyingRef.current || isPreparing || isUnavailable) return;

    const activeContextKey = contextKey;
    copyingRef.current = true;
    setRetrievingKey(activeContextKey);
    if (feedback === 'failed' || feedback === 'prepare-failed') {
      setFeedbackState(current => ({
        key: activeContextKey,
        status: 'idle',
        fallbackText: current.key === activeContextKey ? current.fallbackText : '',
      }));
    }
    let activeLinkState = linkState;
    let targetText = '';

    try {
      if (!resolvedUrl && !cachedFallbackText) {
        if (typeof onEnsurePrepared !== 'function') {
          return;
        }
        setRetrievingKey(activeContextKey);
        activeLinkState = await onEnsurePrepared();
        if (!mountedRef.current || contextKeyRef.current !== activeContextKey) return;
        if (activeLinkState?.status !== 'ready' || !activeLinkState?.url) {
          setFeedbackState({ key: activeContextKey, status: 'prepare-failed', fallbackText: '' });
          onFeedbackChange?.('prepare-failed', activeLinkState);
          return;
        }
      }

      targetText = typeof copyTextOverride === 'function'
        ? copyTextOverride(activeLinkState)
        : (activeLinkState?.url || cachedFallbackText);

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
      onFeedbackChange?.('copied', activeLinkState);
      if (notifyGlobal && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('zaylope:link-copied', { detail: { confirmed: Boolean(!activeLinkState?.isDemo && activeLinkState?.linkId) } }));
      }
      if (!activeLinkState?.isDemo && activeLinkState?.linkId) {
        void savedAffiliateLinksStore.recordLinkAction(activeLinkState.linkId, 'COPY').catch(() => {});
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (mountedRef.current && contextKeyRef.current === activeContextKey) {
          setFeedbackState({ key: activeContextKey, status: 'idle', fallbackText: '' });
          onFeedbackChange?.('idle', activeLinkState);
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
        status: targetText || resolvedUrl || cachedFallbackText ? 'failed' : 'prepare-failed',
        fallbackText: targetText || resolvedUrl || cachedFallbackText || '',
      });
      onFeedbackChange?.(targetText || resolvedUrl || cachedFallbackText ? 'failed' : 'prepare-failed', activeLinkState);
    } finally {
      if (mountedRef.current) {
        setRetrievingKey(current => (current === activeContextKey ? '' : current));
      }
      if (contextKeyRef.current === activeContextKey) copyingRef.current = false;
    }
  };

  let label = (linkState?.canRetry || effectiveFeedback === 'prepare-failed') ? `Retry ${buttonLabel}` : buttonLabel;
  let Icon = Copy;
  let stateClass = '';

  if (isPreparing) {
    label = resolvedUrl || cachedFallbackText ? 'Copying...' : 'Preparing link…';
    Icon = Loader2;
    stateClass = 'zp-copy-preparing';
  } else if (isUnavailable) {
    label = linkState?.errorCode === 'membership_missing' ? 'Membership ID unavailable'
      : linkState?.errorCode === 'membership_inactive' ? 'Membership inactive'
      : (linkState?.errorCode === 'membership_auth_required' || linkState?.errorCode === 'affiliate_auth_required' || linkState?.status === 'unauthenticated') ? 'Sign in to share'
      : linkState?.errorCode === 'product_ineligible' ? 'Product sharing unavailable'
      : linkState?.errorCode === 'affiliate_origin_invalid' ? 'Link setup unavailable'
      : linkState?.errorCode === 'affiliate_forbidden' ? 'Sharing unavailable'
      : 'Try again later';
    Icon = AlertCircle;
    stateClass = 'zp-copy-unavailable';
  } else if (effectiveFeedback === 'copied') {
    label = 'Copied!';
    Icon = Check;
    stateClass = 'zp-copy-copied';
  } else if (effectiveFeedback === 'failed') {
    label = 'Retry Copy';
    Icon = AlertCircle;
    stateClass = 'zp-copy-failed';
  }

  const ariaLabel = isPreparing
    ? `Preparing affiliate link for ${productName}`
    : isUnavailable
      ? `Affiliate link unavailable for ${productName}`
      : effectiveFeedback === 'copied'
        ? `Copied affiliate link for ${productName}`
        : effectiveFeedback === 'failed'
          ? `Copy failed for ${productName}. Retry copying link`
          : (linkState?.canRetry || effectiveFeedback === 'prepare-failed')
            ? `Failed to prepare link for ${productName}. Retry copying link`
            : `Copy affiliate link for ${productName}`;

  const inlineNotice = (() => {
    if (isPreparing) return null;
    if (effectiveFeedback === 'failed') {
      return { text: 'Unable to copy. Please try again.', isError: true };
    }
    if (showReason && linkState?.reason) {
      return { text: linkState.reason, isError: Boolean(linkState.canRetry || isUnavailable) };
    }
    if (effectiveFeedback === 'prepare-failed' && !linkState?.reason) {
      return { text: 'Unable to prepare your link. Please try again.', isError: true };
    }
    return null;
  })();

  const srStatusText = effectiveFeedback === 'copied' && !onFeedbackChange
    ? `Link copied successfully! ${productName} link copied to clipboard.`
    : '';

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
        data-copy-state={isPreparing ? 'preparing' : isUnavailable ? 'unavailable' : effectiveFeedback}
      >
        {isPreparing ? <MotionArtwork kind="affiliate" size={iconSize} /> : Icon === Check ? <MotionArtwork kind="success" size={iconSize} /> : <Icon size={iconSize} aria-hidden="true" />}
        <span>{label}</span>
      </button>

      {inlineNotice && (
        <p
          className={inlineNotice.isError ? 'zp-copy-error-note' : 'zp-link-reason'}
          role="status"
          aria-live="polite"
        >
          {inlineNotice.text}
        </p>
      )}
      {srStatusText && (
        <span className="af-sr" role="status" aria-live="polite">{srStatusText}</span>
      )}

      {showManualFallback && effectiveFeedback === 'failed' && manualFallbackText && (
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
