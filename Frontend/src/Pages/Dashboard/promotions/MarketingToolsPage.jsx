import { Download } from 'lucide-react';
import CopyLinkButton from '../affiliate-links/CopyLinkButton';
import { useAffiliateLink } from '../affiliate-links/useAffiliateLink';
import ProductArtwork from '../product-catalog/components/ProductArtwork';
import { getPrimaryProductImage } from '../services/productCatalogService';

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

  const imageSource = getPrimaryProductImage(product);

  return (
    <article className="af-panel">
      <ProductArtwork
        product={product}
        className="af-tool-image"
        isDemo={!product?.isApiProduct}
      />
      <h2>{product.name}</h2>
      <p>{product.description || `Discover ${product.name.toLowerCase()} on ZAYLO.`}</p>
      {imageSource && (
        <a className="af-primary" href={imageSource} download>
          <Download size={16} aria-hidden="true" /> Download image
        </a>
      )}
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
