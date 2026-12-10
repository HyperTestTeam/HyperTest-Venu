import { Layers, PackageCheck, Ruler, Wallet } from 'lucide-react';
import { productPresentation, productMoney as money } from './productPresentation';

export default function ProductFacts({ product }) {
  const info = productPresentation(product);
  const fabric = typeof product.qualityFabricType === 'string' ? product.qualityFabricType.trim() : '';
  const size = typeof product.sizes === 'string' ? product.sizes.trim() : '';
  const hasAvailability = product.isApiProduct && (product.inStock || Number.isFinite(product.stockQuantity));
  const specs = [
    { label: 'Fabric', value: fabric, Icon: Layers },
    { label: 'Size', value: size, Icon: Ruler },
    {
      label: 'Availability',
      value: hasAvailability ? (product.inStock && product.stockQuantity !== 0 ? 'In stock' : 'Out of stock') : '',
      Icon: PackageCheck,
    },
  ].filter(spec => spec.value);
  return (
    <>
      <div className="zp-product-prices">
        <strong>{info.hasPrice ? money(product.price) : 'Price unavailable'}</strong>
        {Number.isFinite(product.original) && product.original > 0 && (
          <span className="zp-mrp">
            MRP {info.hasPrice && product.original > product.price ? <del>{money(product.original)}</del> : money(product.original)}
          </span>
        )}
        {info.discount > 0 && <span>{info.discount}% off</span>}
      </div>

      {info.hasPrice && Number.isFinite(product.original) && product.original > product.price && (
        <p className="zp-customer-savings">You save {money(product.original - product.price)}</p>
      )}

      <div className="zp-potential">
        <span><Wallet size={20} aria-hidden="true" /> Potential earnings</span>
        <strong>{info.earnings ?? 'Unavailable'}</strong>
        {info.earnings && <small>{info.earningsSubLabel}</small>}
      </div>

      {specs.length > 0 && (
        <dl className="zp-product-attributes">
          {specs.map(({ label, value, Icon }) => (
            <div className="zp-product-spec" key={label}>
              <dt><Icon size={18} aria-hidden="true" />{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
