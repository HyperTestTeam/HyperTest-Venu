import { Footprints, Gem, Layers, Ruler, Shirt, ShoppingBag, Sparkles, Tag } from 'lucide-react';
import { parseProductSizes, specificationDisplayValue } from './productSpecificationDisplay';

const SPEC_ICONS = {
  material: (domain) => {
    if (domain === 'jewellery') return Gem;
    if (domain === 'clothing') return Shirt;
    if (domain === 'footwear') return Footprints;
    if (domain === 'accessories') return ShoppingBag;
    return Layers;
  },
  secondaryMaterial: () => Layers,
  size: () => Ruler,
  collection: () => Sparkles,
  brand: () => Tag,
};

export default function ProductFacts({ specs }) {
  if (!specs.length) return null;

  return (
    <dl
      className="zp-product-attributes"
      data-count={specs.length}
      data-has-category={specs.some(spec => spec.key === 'category') ? 'true' : 'false'}
    >
      {specs.map(({ key, label, value, domain }) => {
        const Icon = SPEC_ICONS[key]?.(domain) || Tag;
        const sizes = key === 'size' ? parseProductSizes(value) : null;
        const wide = value.length > 70 || (sizes && (sizes.length > 8 || sizes.some(size => size.length > 18)));
        return (
          <div className={`zp-product-spec${wide ? ' is-wide' : ''}`} data-spec-key={key} key={key}>
            <dt>
              <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
              <span>{label}</span>
            </dt>
            <dd>{sizes ? <ul className="zp-product-size-tags" aria-label={label}>
              {sizes.map(size => <li className="zp-product-size-tag" key={size}>{size}</li>)}
            </ul> : specificationDisplayValue({ key, label, value })}</dd>
          </div>
        );
      })}
    </dl>
  );
}
