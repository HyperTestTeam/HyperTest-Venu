import { Download } from 'lucide-react';

export default function MarketingToolsPage({ catalog, copyText, demoLink }) {
  return (
    <>
      <div className="af-page-heading">
        <h1>Your next share, made easier.</h1>
        <p>Original local artwork and demo captions. Disclose your affiliate relationship when sharing.</p>
      </div>
      <div className="af-product-grid">
        {catalog.map(product => (
          <article className="af-panel" key={product.id}>
            <img
              className="af-tool-image"
              src={`/affiliate/products/${product.id}.svg`}
              alt={product.name}
              width="240"
              height="240"
              loading="lazy"
            />
            <h2>{product.name}</h2>
            <p>Discover {product.name.toLowerCase()} in this sample Zaylo collection. Demo offer; live price and availability unconfirmed.</p>
            <a className="af-primary" href={`/affiliate/products/${product.id}.svg`} download>
              <Download size={16} /> Download original SVG
            </a>
            <button
              onClick={() => copyText(
                `Affiliate disclosure: I may earn from qualifying purchases once live tracking is available. Sample product: ${product.name}. ${demoLink(product)}`,
              )}
            >
              Copy demo caption
            </button>
          </article>
        ))}
      </div>
    </>
  );
}
