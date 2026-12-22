import goldenCoupon from '../../assets/icons/zaylope-golden-coupon-v2.svg';
import { CouponLoadingText } from './EarningsRewardArtwork';
import './history-loading.css';

export default function TransactionHistoryLoading({ coupon = false }) {
  return <div className={`ep-history-loading${coupon ? ' is-coupon' : ''}`}>
    <svg className="ep-history-receipt" viewBox="0 0 120 120" width={116} height={116} fill="none" aria-hidden="true" focusable="false">
      <circle cx="58" cy="65" r="43" fill="var(--receipt-soft)" />
      <path d="M27 13H85Q90 13 90 18V110L81 104L72 110L63 104L54 110L45 104L36 110L27 116Z" fill="#fff" stroke="currentColor" strokeWidth="1.8" />
      <rect x="37" y="24" width="44" height="20" rx="4" fill={coupon ? '#efc04a' : '#07543d'} />
      <text x="59" y="38" textAnchor="middle" fill={coupon ? '#775014' : '#fff'} fontSize={coupon ? 9 : 16} fontWeight="600">{coupon ? 'COUPON' : '₹'}</text>
      {[0, 1, 2].map(index => <g key={index} className={`ep-receipt-line ep-receipt-line--${index}`}>
        <circle cx="36" cy={56 + index * 12} r="2.5" fill="currentColor" />
        <path d={`M44 ${56 + index * 12}H${78 - index * 5}`} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </g>)}
      {coupon ? <>
        <path d="M103 22V34M97 28H109" stroke="currentColor" strokeWidth="1.5" opacity=".6" />
        <g transform="rotate(-12 89 84)"><image className="ep-receipt-coupon" href={goldenCoupon} x="60" y="65" width="58" height="38" /></g>
      </> : <g>
        <circle cx="93" cy="92" r="20" fill="#fff" stroke="#d6e9df" strokeWidth="2" />
        <path d="M77 92A16 16 0 0 1 93 76" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <path className="ep-receipt-clock-hand" d="M93 81V92L100 97" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>}
    </svg>
    <CouponLoadingText>{coupon ? 'Loading coupon history' : 'Loading withdrawals'}</CouponLoadingText>
  </div>;
}
