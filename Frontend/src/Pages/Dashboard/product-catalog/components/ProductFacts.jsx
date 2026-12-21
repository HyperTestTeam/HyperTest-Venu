import { Footprints, Gem, Layers, Ruler, Shirt, ShoppingBag, Sparkles, Tag } from 'lucide-react';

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
    <dl className="zp-product-attributes">
      {specs.map(({ key, label, value, domain }) => {
        const Icon = SPEC_ICONS[key]?.(domain) || Tag;
        return (
          <div className="zp-product-spec" key={key}>
            <dt>
              <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>{label}</span>
            </dt>
            <dd>{value}</dd>
          </div>
        );
      })}
    </dl>
  );
}
