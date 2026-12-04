export default function SaleStatusIndicator({ status = 'Upcoming' }) {
  const normalized = status === 'Live' ? 'live' : status === 'Ended' ? 'ended' : 'upcoming';

  return (
    <span className={`zp-cal-status zp-cal-status-${normalized}`}>
      <svg
        width="10"
        height="10"
        viewBox="0 0 10 10"
        aria-hidden="true"
        focusable="false"
      >
        {normalized === 'ended' ? (
          <circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        ) : (
          <circle cx="5" cy="5" r="4" fill="currentColor" />
        )}
      </svg>
      <span>{status}</span>
    </span>
  );
}
