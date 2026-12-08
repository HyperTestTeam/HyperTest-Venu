import './product-loading.css';

export default function ProductCardSkeleton({ compact = false }) {
  return (
    <article className={`af-product zp-product-card zp-card-skeleton ${compact ? 'zp-trending-card' : ''}`} aria-hidden="true">
      <div className="zp-product-art zp-skeleton-block" />
      <div className="zp-card-body">
        <span className="zp-skeleton-block zp-skeleton-brand" />
        <span className="zp-skeleton-block zp-skeleton-title" />
        <span className="zp-skeleton-block zp-skeleton-title" />
        <hr className="zp-card-divider" />
        <div className="zp-skeleton-columns"><span className="zp-skeleton-block" /><span className="zp-skeleton-block" /></div>
        <hr className="zp-card-divider" />
        <div className="zp-skeleton-actions"><span className="zp-skeleton-block" /><span className="zp-skeleton-block" /></div>
        <span className="zp-skeleton-block zp-skeleton-title" />
      </div>
    </article>
  );
}
export function ProductGridSkeleton({ count = 6 }) {
  return <div className="af-product-grid" aria-busy="true" aria-label="Loading products"><span className="zp-loading-announcement" role="status">Loading products</span>{Array.from({ length: count }, (_, i) => <ProductCardSkeleton key={i} />)}</div>;
}
