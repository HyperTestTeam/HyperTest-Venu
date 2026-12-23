import { useEffect, useRef, useState } from 'react';
import { savedAffiliateLinksStore } from '../services/savedAffiliateLinksStore';
import { AlertCircle, CheckCircle2, Copy, Loader2 } from 'lucide-react';
import { reportAffiliateCopySuccess } from './affiliateCopyEvents.js';
import CopyLinkManualDialog from './CopyLinkManualDialog.jsx';
import { copyAffiliateLink } from './clipboard.js';
import './copy-link-dialog.css';

const COPIED_RESET_MS = 2000;

export default function CopyLinkButton({
  linkState,
  productId = '',
  productName = 'product',
  userId = '',
  onEnsurePrepared,
  className = '',
  showReason = true,
  iconSize = 18,
  buttonLabel = 'Copy Link',
  copyTextOverride = null,
  notifyGlobal = true,
  activeAction = null,
  actionBlocked = false,
  onActionStart,
  onActionEnd,
}) {
  const resolvedUrl = linkState?.status === 'ready' && linkState?.url ? linkState.url : '';
  const contextKey = `${String(userId)}::${String(productId)}::${linkState?.variantId || ''}`;

  const [feedbackState, setFeedbackState] = useState({ key: contextKey, status: 'idle' });
  const [retrievingKey, setRetrievingKey] = useState('');
  const [manualCopyState, setManualCopyState] = useState({ key: '', text: '' });
  const [failureState, setFailureState] = useState({ key: '', text: '' });
  const timerRef = useRef(null);
  const copyingRef = useRef(false);
  const mountedRef = useRef(true);
  const contextKeyRef = useRef(contextKey);

  const feedback = feedbackState.key === contextKey ? feedbackState.status : 'idle';
  const retrieving = retrievingKey === contextKey;
  const manualCopyText = manualCopyState.key === contextKey ? manualCopyState.text : '';
  const failureText = failureState.key === contextKey ? failureState.text : '';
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

  const isLinkRequestPending = linkState?.status === 'preparing';
  const isPreparing = activeAction === 'copy' || retrieving;
  const isIdle = linkState?.status === 'idle';
  const isUnavailable = !isPreparing && !isLinkRequestPending && !retrieving && !isIdle && !resolvedUrl && !linkState?.canRetry;
  const isActionLocked = !isUnavailable &&
    (actionBlocked || Boolean(activeAction && activeAction !== 'copy'));

  const handleCopy = () => {
    if (copyingRef.current || isPreparing || isLinkRequestPending || isActionLocked || isUnavailable) return;
    const actionStarted = typeof onActionStart === 'function' ? onActionStart() : true;
    if (actionStarted === false) return;

    const activeContextKey = contextKey;
    copyingRef.current = true;
    setRetrievingKey(activeContextKey);
    setFeedbackState({ key: activeContextKey, status: 'idle' });
    setManualCopyState({ key: '', text: '' });
    setFailureState({ key: '', text: '' });

    let copyPromise;
    try {
      copyPromise = copyAffiliateLink({
        linkState,
        onEnsurePrepared,
        copyTextOverride,
        isCurrent: () => mountedRef.current && contextKeyRef.current === activeContextKey,
      });
    } catch {
      copyPromise = Promise.resolve({ status: 'prepare-failed', linkState, url: '' });
    }

    void Promise.resolve(copyPromise)
      .then(result => {
        if (!mountedRef.current || contextKeyRef.current !== activeContextKey) return;
        if (result?.status === 'cancelled') return;

        if (result?.status === 'copied') {
          const copiedLink = result.linkState || linkState;
          setFeedbackState({ key: activeContextKey, status: 'copied' });
          reportAffiliateCopySuccess({
            linkState: copiedLink,
            isAffiliateLinkCopy: typeof copyTextOverride !== 'function',
            notifyGlobal,
            dispatchEvent: (type, detail) => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent(type, { detail }));
              }
            },
            recordLinkAction: savedAffiliateLinksStore.recordLinkAction,
          });
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            if (mountedRef.current && contextKeyRef.current === activeContextKey) {
              setFeedbackState({ key: activeContextKey, status: 'idle' });
            }
          }, COPIED_RESET_MS);
          return;
        }

        if (result?.status === 'copy-failed') {
          if (result.url) {
            setManualCopyState({ key: activeContextKey, text: result.url });
          } else {
            setFailureState({ key: activeContextKey, text: 'Unable to copy this text. Please try again.' });
          }
          return;
        }

        const reason = result?.linkState?.reason || 'Unable to prepare your link. Please try again.';
        setFeedbackState({ key: activeContextKey, status: 'prepare-failed' });
        setFailureState({ key: activeContextKey, text: reason });
      })
      .catch(() => {
        if (!mountedRef.current || contextKeyRef.current !== activeContextKey) return;
        if (resolvedUrl) {
          setManualCopyState({ key: activeContextKey, text: resolvedUrl });
        } else {
          setFailureState({
            key: activeContextKey,
            text: 'Unable to prepare your link. Please try again.',
          });
        }
      })
      .finally(() => {
        if (mountedRef.current) {
          setRetrievingKey(current => (current === activeContextKey ? '' : current));
        }
        if (contextKeyRef.current === activeContextKey) copyingRef.current = false;
        if (typeof onActionEnd === 'function') onActionEnd();
      });
  };

  let label = buttonLabel;
  let Icon = Copy;
  let stateClass = '';

  if (isPreparing) {
    label = 'Preparing link…';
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
    label = 'Link Copied';
    Icon = CheckCircle2;
    stateClass = 'zp-copy-copied';
  }

  const ariaLabel = isPreparing
    ? `Preparing affiliate link for ${productName}`
    : isUnavailable
      ? `Affiliate link unavailable for ${productName}`
      : effectiveFeedback === 'copied'
        ? `Copied affiliate link for ${productName}`
        : `Copy affiliate link for ${productName}`;

  const inlineNotice = !isPreparing && !retrieving
    ? failureText
      ? { text: failureText, isError: true }
      : showReason && linkState?.reason
        ? { text: linkState.reason, isError: Boolean(linkState.canRetry || isUnavailable) }
        : null
    : null;

  const srStatusText = effectiveFeedback === 'copied'
    ? typeof copyTextOverride === 'function'
      ? `${buttonLabel} copied to clipboard.`
      : `Affiliate link copied. ${productName} link copied to clipboard.`
    : '';

  return (
    <div className={`zp-copy-wrap ${className}`.trim()}>
      <button
        type="button"
        className={`zp-copy-btn ${stateClass}${isActionLocked ? ' is-action-locked' : ''}`.trim()}
        onClick={handleCopy}
        disabled={isUnavailable || isPreparing || isLinkRequestPending || retrieving || isActionLocked}
        aria-busy={isPreparing || retrieving}
        aria-label={ariaLabel}
        title={isUnavailable && linkState?.reason ? linkState.reason : undefined}
        data-copy-state={isPreparing ? 'preparing' : isUnavailable ? 'unavailable' : effectiveFeedback}
      >
        {isPreparing
          ? <Loader2 size={18} aria-hidden="true" className="zp-spin zp-action-spinner" />
          : <Icon size={iconSize} aria-hidden="true" />}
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

      <CopyLinkManualDialog
        url={manualCopyText}
        label={typeof copyTextOverride === 'function' ? 'Copy text' : 'Affiliate link'}
        onClose={() => setManualCopyState({ key: '', text: '' })}
      />
    </div>
  );
}
