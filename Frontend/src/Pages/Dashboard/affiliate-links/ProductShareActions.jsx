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
  const [sharingPending, setSharingPending] = useState(false);
  const sharingRef = useRef(false);

  const isReady = linkState?.status === 'ready' && Boolean(linkState?.url);
  const isIdle = linkState?.status === 'idle';
  const isPreparing = linkState?.status === 'preparing' || sharingPending;
  const isUnavailable = !isReady && !isIdle && !isPreparing && !linkState?.canRetry;
  const affiliateUrl = isReady ? linkState.url : '';

  const handleShare = async () => {
    if (sharingRef.current || isPreparing || isUnavailable) return;

    if (isReady) {
      onShare?.(product, linkState);
      return;
    }

    if (typeof onEnsurePrepared !== 'function') return;
    sharingRef.current = true;
    setSharingPending(true);
    try {
      const resolved = await onEnsurePrepared();
      if (resolved?.status === 'ready' && resolved?.url) {
        onShare?.(product, resolved);
      }
    } finally {
      setSharingPending(false);
      sharingRef.current = false;
    }
  };

  return (
    <div className={`zp-card-actions-wrap ${className}`.trim()}>
      <div className="zp-share-grid">
        <WhatsAppShareButton
          product={product}
          affiliateUrl={affiliateUrl}
          isDemo={Boolean(linkState?.isDemo)}
          linkStatus={linkState?.status || 'unavailable'}
          preparing={isPreparing}
          disabled={isUnavailable}
          onEnsurePrepared={onEnsurePrepared}
          onFallbackShare={onShare}
          label="WhatsApp"
          className="zp-whatsapp-btn"
        />
        <button
          type="button"
          className="zp-share-btn"
          onClick={handleShare}
          disabled={isUnavailable || isPreparing}
          aria-busy={isPreparing}
          aria-label={
            isPreparing
              ? `Preparing share link for ${product?.name || 'product'}`
              : isUnavailable
                ? `Share unavailable for ${product?.name || 'product'}`
                : `Share ${product.name}`
          }
          title={isUnavailable && linkState?.reason ? linkState.reason : undefined}
        >
          {isPreparing
            ? <Loader2 size={18} aria-hidden="true" className="zp-spin" />
            : <Share2 size={18} aria-hidden="true" />}
          <span>{isPreparing ? 'Preparing...' : 'Share'}</span>
        </button>
      </div>
      <CopyLinkButton
        linkState={linkState}
        productId={product?.id || ''}
        productName={product?.name || 'product'}
        userId={userId}
        onEnsurePrepared={onEnsurePrepared}
      />
    </div>
  );
}
