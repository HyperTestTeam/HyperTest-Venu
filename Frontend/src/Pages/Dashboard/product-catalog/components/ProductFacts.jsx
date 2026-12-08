import { productPresentation, productMoney as money } from './productPresentation';

export default function ProductFacts({ product }) {
  const info = productPresentation(product);
  const campaignWindow = info.campaign
    ? `${info.campaign.start} to ${info.campaign.end}`
    : null;

  return (
    <>
      <div className="zp-product-prices">
        <strong>{info.hasPrice ? money(product.price) : 'Price unavailable'}</strong>
        {info.showDiscount && (
          <>
            <del>{money(product.original)}</del>
            <span>{info.discount}% off{info.isDemo ? ' · sample' : ''}</span>
          </>
        )}
      </div>

      {info.hasRate && info.earnings ? (
        <div className="zp-potential">
          <span>{info.isDemo ? 'Illustrative potential earnings' : 'Potential earnings'}</span>
          <strong>{info.earnings}</strong>
          <small>
            {`${info.isDemo ? 'Sample earning rate' : 'Earning rate'}: ${product.rate}% · ${info.eligibilityText}`}
          </small>
        </div>
      ) : (
        <div className="zp-potential is-unavailable">
          <span>Earnings rate not available</span>
          <small>{info.eligibilityText}</small>
        </div>
      )}

      <p className={`zp-offer zp-offer-${info.status || 'unknown'}`}>
        {info.offerText}
        {campaignWindow && <span> ({campaignWindow})</span>}
        {info.status === 'Ended' && <span> · displayed price is illustrative</span>}
      </p>

      {info.description && <p className="zp-details-description">{info.description}</p>}
    </>
  );
}
