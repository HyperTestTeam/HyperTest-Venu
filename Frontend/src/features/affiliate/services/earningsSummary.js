const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function getInitialEarningsSummary() {
  return {
    status: 'unavailable',
    totalPaise: null,
    redeemedPaise: null,
    approvedPaise: null,
    pendingPaise: null,
  };
}

export function formatInrFromPaise(paise) {
  if (typeof paise !== 'number' || !Number.isSafeInteger(paise) || paise < 0) {
    return '—';
  }
  return inrFormatter.format(paise / 100);
}

export function formatEarningsAmount(summary) {
  if (summary?.status !== 'available') return '—';
  return formatInrFromPaise(summary.totalPaise);
}

export function getEarningsStatusMessage(status) {
  if (status === 'loading') return 'Loading your total earnings…';
  if (status === 'error') return 'Earnings are temporarily unavailable. Try again later.';
  if (status === 'available') return 'Earnings reported by the affiliate service.';
  return 'Earnings are unavailable from the current service.';
}
