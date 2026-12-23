import { useRef, useState } from 'react';
import { Loader2, Share2 } from 'lucide-react';
import WhatsAppShareButton from './WhatsAppShareButton';
import CopyLinkButton from './CopyLinkButton';

export default function ProductShareActions({
  product,
  linkState,
  userId = '',
  onShare,
  onEnsurePrepared,
  className = '',
}) {
  const [activeAction, setActiveAction] = useState(null);
  const activeActionRef = useRef(null);

  const isReady = linkState?.status === 'ready' && Boolean(linkState?.url);
  const isIdle = linkState?.status === 'idle';
  const isLinkRequestPending = linkState?.status === 'preparing';
  const isUnavailable = !isReady && !isIdle && !isLinkRequestPending && !linkState?.canRetry;
  const affiliateUrl = isReady ? linkState.url : '';

  const beginAction = action => {
    if (activeActionRef.current) return false;
    activeActionRef.current = action;
    setActiveAction(action);
    return true;
  };

  const finishAction = action => {
    if (activeActionRef.current !== action) return;
    activeActionRef.current = null;
    setActiveAction(null);
  };

  const prepareWhatsAppLink = async () => {
    if (typeof onEnsurePrepared !== 'function' || !beginAction('whatsapp')) return null;
    try {
      return await onEnsurePrepared();
    } finally {
      finishAction('whatsapp');
    }
  };

  const handleWhatsAppFallback = async (...args) => {
    if (!beginAction('whatsapp')) return;
    try {
      return await onShare?.(...args);
    } finally {
      finishAction('whatsapp');
    }
  };

  const handleShare = async () => {
    if (
      activeActionRef.current
      || isLinkRequestPending
      || isUnavailable
      || (!isReady && typeof onEnsurePrepared !== 'function')
      || !beginAction('share')
    ) return;

    try {
      if (isReady) {
        await onShare?.(product, linkState);
      } else {
        const resolved = await onEnsurePrepared();
        if (resolved?.status === 'ready' && resolved?.url) {
          await onShare?.(product, resolved);
        }
      }
    } finally {
      finishAction('share');
    }
  };

  const copyActionBlocked = isLinkRequestPending
    ? activeAction !== 'copy'
    : Boolean(activeAction && activeAction !== 'copy');
  const whatsappActionLocked = !isUnavailable && (
    (isLinkRequestPending && activeAction !== 'whatsapp')
    || Boolean(activeAction && activeAction !== 'whatsapp')
  );
  const shareActionLocked = !isUnavailable && (
    (isLinkRequestPending && activeAction !== 'share')
    || Boolean(activeAction && activeAction !== 'share')
  );
  const whatsappBlocked = isUnavailable || whatsappActionLocked;
  const shareBlocked = isUnavailable || shareActionLocked;

  return (
    <div className={`zp-card-actions-wrap ${className}`.trim()} data-active-action={activeAction || undefined}>
      <div className="zp-share-grid">
        <WhatsAppShareButton
          product={product}
          affiliateUrl={affiliateUrl}
          isDemo={Boolean(linkState?.isDemo)}
          linkStatus={
            isLinkRequestPending && activeAction !== 'whatsapp'
              ? 'idle'
              : linkState?.status || 'unavailable'
          }
          preparing={activeAction === 'whatsapp'}
          disabled={whatsappBlocked}
          onEnsurePrepared={prepareWhatsAppLink}
          onFallbackShare={handleWhatsAppFallback}
          label="WhatsApp"
          className={`zp-whatsapp-btn${activeAction === 'whatsapp' ? ' is-action-loading' : ''}${whatsappActionLocked ? ' is-action-locked' : ''}`}
        />
        <button
          type="button"
          className={`zp-share-btn${activeAction === 'share' ? ' is-action-loading' : ''}${shareActionLocked ? ' is-action-locked' : ''}`}
          onClick={handleShare}
          disabled={shareBlocked}
          aria-busy={activeAction === 'share'}
          aria-label={
            activeAction === 'share'
              ? `Preparing share link for ${product?.name || 'product'}`
              : isUnavailable
                ? `Share unavailable for ${product?.name || 'product'}`
                : `Share ${product.name}`
          }
          title={isUnavailable && linkState?.reason ? linkState.reason : undefined}
        >
          {activeAction === 'share'
            ? <Loader2 size={18} aria-hidden="true" className="zp-spin zp-action-spinner" />
            : <Share2 size={18} aria-hidden="true" />}
          <span>{activeAction === 'share' ? 'Preparing...' : 'Share'}</span>
        </button>
      </div>
      <CopyLinkButton
        linkState={linkState}
        productId={product?.id || ''}
        productName={product?.name || 'product'}
        userId={userId}
        onEnsurePrepared={onEnsurePrepared}
        activeAction={activeAction}
        actionBlocked={copyActionBlocked}
        onActionStart={() => beginAction('copy')}
        onActionEnd={() => finishAction('copy')}
      />
    </div>
  );
}
