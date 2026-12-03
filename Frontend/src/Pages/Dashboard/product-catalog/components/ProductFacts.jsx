import { money } from '../../mocks/productCatalogMockData';
import { productPresentation } from './productPresentation';
export default function ProductFacts({ product }) {
  const info = productPresentation(product);
  return <>
    <div className="zp-product-prices"><strong>{info.hasPrice ? money(product.price) : 'Price unavailable'}</strong>{info.showDiscount && <><del>{money(product.original)}</del><span>{info.discount}% off · sample</span></>}</div>
    <div className="zp-potential"><span>Illustrative potential earnings</span><strong>{info.earnings || 'Unavailable'}</strong><small>{info.earnings ? `Sample earning rate: ${product.rate}% · on eligible purchases` : 'Earning rate unavailable'}</small></div>
    <p className={`zp-offer zp-offer-${info.status || 'unknown'}`}>{info.offerText}{info.status === 'Ended' && <span> · displayed price is illustrative</span>}</p>
  </>;
}
