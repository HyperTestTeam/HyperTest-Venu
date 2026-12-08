import { Check, Sparkles } from 'lucide-react';
import { money } from '../mocks/productCatalogMockData';

export default function RewardProductCard({
  product,
  active,
  exceeds,
  exactMatch = false,
  remaining,
  describeId,
  className = '',
  onToggle,
}) {
  return (
    <article
      className={`${className ? `${className} ` : ''}reward-card ${active ? 'reward-selected' : ''} ${exceeds ? 'reward-exceeds' : ''}`}
    >
      <div className="reward-image" style={{ backgroundColor: product.color || '#eef4ef' }}>
        <img
          src={`/affiliate/products/${product.assetId}.svg`}
          alt={product.name}
          width="800"
          height="800"
          loading="lazy"
        />
        {active ? (
          <span className="reward-check">
            <Check size={13} aria-hidden="true" /> Selected
          </span>
        ) : exactMatch ? (
          <span className="reward-exact-badge">
            <Sparkles size={12} aria-hidden="true" /> Exact match
          </span>
        ) : null}
      </div>
      <div className="reward-card-body">
        <small>{product.category}</small>
        <h3 title={product.name}>{product.name}</h3>
        {exceeds && (
          <small className="reward-fit" id={describeId}>
            Needs {money((product.pricePaise - remaining) / 100)} more allowance
          </small>
        )}
        <div className="reward-card-action">
          <strong>{money(product.pricePaise / 100)}</strong>
          <button
            type="button"
            disabled={exceeds}
            aria-pressed={active}
            aria-label={`${active ? 'Remove' : 'Add'} ${product.name}`}
            aria-describedby={exceeds ? describeId : undefined}
            onClick={() => onToggle(product.id)}
          >
            {active ? 'Remove' : 'ADD +'}
          </button>
        </div>
      </div>
    </article>
  );
}
