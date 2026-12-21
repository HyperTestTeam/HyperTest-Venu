// Native 24px financial icons with balanced filled and rounded-stroke weights.
export function EarningsWalletIcon() {
  return <svg className="af-earnings-wallet" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M5 2a3 3 0 0 0-3 3v14a3 3 0 0 0 3 3h15V8H6a1 1 0 0 1 0-2h14V2H5Z" />
    <path d="M15 10h7v8h-7a4 4 0 0 1 0-8Z" stroke="var(--af-earnings-trigger-bg, #f2f5f4)" strokeWidth="1.5" />
    <circle cx="16" cy="14" r="1.2" fill="var(--af-earnings-trigger-bg, #f2f5f4)" />
  </svg>;
}

export function WithdrawnIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M9 2h6v8h6l-9 9-9-9h6V2ZM3 20.5h18v2.5H3v-2.5Z" />
  </svg>;
}

export function ApprovedIcon() {
  return <svg className="af-approved-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m2 12 5 5L19 5M10 17l3 3L22.5 10" />
  </svg>;
}

export function PendingCommissionIcon() {
  return <svg className="af-pending-icon" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M5 4H4a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h7v-3H5V7h1V4Zm10 0h1a2 2 0 0 1 2 2v5h-3V4Z" />
    <rect x="6" y="1" width="8" height="6" rx="2" />
    <circle cx="17" cy="17" r="6" stroke="var(--zp-surface, #fff)" strokeWidth="1.5" />
    <path d="M17 13.7V17l2.2 1.5" fill="none" stroke="var(--zp-surface, #fff)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}
