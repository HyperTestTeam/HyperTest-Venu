import { CouponLoadingText } from './EarningsRewardArtwork';
import './earnings-summary-motion.css';

export default function BalanceLoading() {
  return <span className="ep-balance-pending">
    <svg width={36} height={36} viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false">
      {[0, 1].map(index => <g key={index} className={`ep-wallet-coin ep-wallet-coin--${index}`}>
        <circle cx={19 + index * 10} cy="8" r="5.5" fill="#f0c24f" stroke="#c99424" />
        <text x={19 + index * 10} y="10.5" textAnchor="middle" fill="#795414" fontSize="8" fontWeight="600">₹</text>
      </g>)}
      <path d="M7 22V17L37 13V22" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <rect x="5" y="22" width="38" height="21" rx="4" fill="#0a493b" stroke="currentColor" strokeWidth="2" />
      <path d="M34 28H43V37H34A4.5 4.5 0 0 1 34 28Z" fill="#0a493b" stroke="currentColor" strokeWidth="2" />
      <circle cx="35" cy="32.5" r="1.5" fill="currentColor" />
    </svg>
    <CouponLoadingText>Loading balance</CouponLoadingText>
  </span>;
}
