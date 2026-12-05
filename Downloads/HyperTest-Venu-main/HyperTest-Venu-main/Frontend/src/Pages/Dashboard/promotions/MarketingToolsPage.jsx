import { Download } from 'lucide-react';
import CopyLinkButton from '../affiliate-links/CopyLinkButton';
import { useAffiliateLink } from '../affiliate-links/useAffiliateLink';

function MarketingToolProductCard({ product, authContext }) {
  const { linkState, ensurePrepared } = useAffiliateLink({
    product,
    userId: authContext?.userId || '',
    isAuthenticated: Boolean(authContext?.isAuthenticated),
    authResolved: Boolean(authContext?.authResolved),
    demoMode: Boolean(authContext?.demoMode),
    autoPrepare: false,
  });

  const formatCaption = resolved => {
    const isDemo = Boolean(resolved?.isDemo);
    return isDemo
      ? `Affiliate disclosure: I may earn from qualifying purchases once live tracking is available. Sample product: ${product.name}. ${resolved.url}`
      : `Affiliate disclosure: I may earn from qualifying purchases. ${product.name}. ${resolved.url}`;
  };

  const imageSource = product.image || `/affiliate/products/${product.assetId || product.id}.svg`;

  return (
    <article className="af-panel">
      <img
        className="af-tool-image"
        src={imageSource}
        alt={product.name}
        width="240"
        height="240"
        loading="lazy"
      />
      <h2>{product.name}</h2>
      <p>Discover {product.name.toLowerCase()} in this sample Zaylo collection. Demo offer; live price and availability unconfirmed.</p>
      <a className="af-primary" href={imageSource} download>
        <Download size={16} /> Download original SVG
      </a>
      <CopyLinkButton
        linkState={linkState}
        productId={product.id}
        productName={product.name}
        userId={authContext?.userId || ''}
        onEnsurePrepared={ensurePrepared}
        buttonLabel="Copy demo caption"
        copyTextOverride={formatCaption}
      />
    </article>
  );
}

export default function MarketingToolsPage({ catalog, authContext = {} }) {
  return (
    <>
      <div className="af-page-heading">
        <h1>Your next share, made easier.</h1>
        <p>Original local artwork and demo captions. Disclose your affiliate relationship when sharing.</p>
      </div>
      <div className="af-product-grid">
        {catalog.map(product => (
          <MarketingToolProductCard
            key={product.id}
            product={product}
            authContext={authContext}
          />
        ))}
      </div>
    </>
  );
}
