import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { buildWhatsAppShareUrl } from './whatsappSharing';

export default function WhatsAppShareButton({
  product,
  affiliateUrl = '',
  isDemo = true,
  linkStatus = 'ready',
  disabled = false,
  preparing = false,
  onEnsurePrepared,
  className = '',
  label = 'WhatsApp',
  iconSize = 18,
}) {
  const [opening, setOpening] = useState(false);
  const openingRef = useRef(false);
  const mountedRef = useRef(true);
  const popupRef = useRef(null);
  const [blockedUrl, setBlockedUrl] = useState('');
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      popupRef.current?.close();
      popupRef.current = null;
    };
  }, []);

  const hasUrl = typeof affiliateUrl === 'string' && affiliateUrl.trim().length > 0;
  const isIdle = linkStatus === 'idle';
  const isPreparing = preparing || opening;
  const isDisabled = disabled || isPreparing || !product?.name || (!hasUrl && !isIdle);

  const handleOnDemandShare = async () => {
    if (openingRef.current || isDisabled || typeof onEnsurePrepared !== 'function') return;
    openingRef.current = true;
    setOpening(true);
    // Reserve the tab during user activation, before asynchronous preparation.
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    popupRef.current = popup;
    try {
      const resolved = await onEnsurePrepared();
      if (!mountedRef.current) return;
      if (resolved?.status === 'ready' && resolved?.url) {
        const waUrl = buildWhatsAppShareUrl(product, resolved.url, {
          isDemo: Boolean(resolved.isDemo),
        });
        if (popup && !popup.closed) {
          popup.location.replace(waUrl);
          popupRef.current = null;
        } else setBlockedUrl(waUrl);
      }
    } finally {
      popupRef.current?.close();
      popupRef.current = null;
      if (mountedRef.current) setOpening(false);
      openingRef.current = false;
    }
  };

  if (blockedUrl) {
    return <a className={`af-whatsapp-share ${className}`.trim()} href={blockedUrl}
      target="_blank" rel="noopener noreferrer" aria-label={`Popup blocked. Open WhatsApp for ${product.name}`}>
      <WhatsAppIcon size={iconSize} /><span>Open WhatsApp</span>
    </a>;
  }

  if (isDisabled) {
    return (
      <button
        type="button"
        disabled
        aria-busy={isPreparing}
        className={`af-whatsapp-share ${className}`.trim()}
        aria-label={isPreparing ? `Preparing WhatsApp link for ${product?.name || 'product'}` : `WhatsApp share unavailable for ${product?.name || 'product'}`}
      >
        {isPreparing ? <Loader2 size={iconSize} aria-hidden="true" className="zp-spin" /> : <WhatsAppIcon size={iconSize} />}
        <span>{isPreparing ? 'Preparing...' : label}</span>
      </button>
    );
  }

  if (!hasUrl && isIdle) {
    return (
      <button
        type="button"
        onClick={handleOnDemandShare}
        className={`af-whatsapp-share ${className}`.trim()}
        aria-label={`Share ${product.name} on WhatsApp`}
      >
        <WhatsAppIcon size={iconSize} />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <a
      className={`af-whatsapp-share ${className}`.trim()}
      href={buildWhatsAppShareUrl(product, affiliateUrl, { isDemo })}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Share ${product.name} on WhatsApp`}
    >
      <WhatsAppIcon size={iconSize} />
      <span>{label}</span>
    </a>
  );
}

function WhatsAppIcon({ size = 18 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} focusable="false">
      <path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.198-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.693.626.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.999-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.002-5.45 4.437-9.884 9.888-9.884 2.64.001 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.886 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 0 5.495 0 12.05c0 2.12.554 4.19 1.608 6.014L0 24l6.093-1.598a12.02 12.02 0 0 0 5.953 1.517h.005c6.554 0 12.05-5.495 12.05-12.05a11.98 11.98 0 0 0-3.537-8.381z" />
    </svg>
  );
}
