import './skeleton.css';

export function Skeleton({ className = '' }) {
  return <span className={`zp-loading-block ${className}`} aria-hidden="true" />;
}

export default function SectionSkeleton({ kind = 'cards', label = 'Loading section', count = 3 }) {
  return <section className={`zp-section-skeleton zp-section-skeleton--${kind}`} aria-label={label} aria-busy="true">
    <span className="zp-loading-sr" role="status">{label}</span>
    <div className="zp-loading-heading" aria-hidden="true"><Skeleton className="zp-loading-title" /><Skeleton className="zp-loading-short" /></div>
    <div className="zp-loading-grid" aria-hidden="true">{Array.from({ length: count }, (_, i) => <div className="zp-loading-card" key={i}>
      <Skeleton className="zp-loading-art" /><Skeleton /><Skeleton className="zp-loading-short" />
    </div>)}</div>
  </section>;
}

export function SectionError({ message, onRetry }) {
  return <div className="zp-section-error" role="alert"><p>{message}</p><button type="button" onClick={onRetry}>Retry</button></div>;
}
