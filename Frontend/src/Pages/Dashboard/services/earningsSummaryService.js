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
    pendingCommissionPaise: null,
    raw: null,
    lastUpdatedAt: null,
  };
}

export function rupeesToPaise(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const decimal = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value).replace(/,/g, '').trim());
  if (!decimal) return null;
  const paise = Number(decimal[1] + (decimal[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : null;
}

export function paiseToDecimal(paise) {
  const digits = String(paise).padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export function mapEarningsApiToSummary(data, { updatedAt = null } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return getInitialEarningsSummary();
  }

  const totalPaise = rupeesToPaise(data.total_earnings);
  const redeemedPaise = rupeesToPaise(data.withdrawn_balance);
  const approvedPaise = rupeesToPaise(data.available_balance);
  const pendingCommissionPaise = rupeesToPaise(data.pending_commission);
  const pendingPaise = rupeesToPaise(data.pending_withdrawal);

  if (totalPaise === null && redeemedPaise === null && approvedPaise === null && pendingPaise === null && pendingCommissionPaise === null) {
    return getInitialEarningsSummary();
  }

  return {
    status: 'available',
    totalPaise,
    redeemedPaise,
    approvedPaise,
    pendingPaise,
    pendingCommissionPaise,
    raw: {
      total_earnings: totalPaise === null ? null : data.total_earnings,
      available_balance: approvedPaise === null ? null : data.available_balance,
      pending_commission: pendingCommissionPaise === null ? null : data.pending_commission,
      pending_withdrawal: pendingPaise === null ? null : data.pending_withdrawal,
      withdrawn_balance: redeemedPaise === null ? null : data.withdrawn_balance,
    },
    lastUpdatedAt: updatedAt,
  };
}

export function formatInrFromPaise(paise) {
  if (typeof paise !== 'number' || !Number.isSafeInteger(paise) || paise < 0) {
    return '—';
  }
  const decimal = paiseToDecimal(paise);
  return inrFormatter.formatToParts(BigInt(decimal.slice(0, -3)))
    .map(part => part.type === 'fraction' ? decimal.slice(-2) : part.value)
    .join('');
}

export function formatEarningsAmount(summary) {
  if (summary?.status !== 'available') return '—';
  return formatInrFromPaise(summary.totalPaise);
}

export function getEarningsStatusMessage(status) {
  if (status === 'loading') return 'Loading your total earnings…';
  if (status === 'error') return 'Unable to load your earnings right now. Please try again.';
  if (status === 'available') return 'Earnings reported by the affiliate service.';
  return 'Earnings are temporarily unavailable.';
}

export function getEarningsErrorMessage(err) {
  if (err?.response?.status === 401 || err?.response?.status === 403) {
    return 'Your session has expired. Please log in again.';
  }
  if (err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '')) {
    return 'Earnings took too long to load. Please retry.';
  }
  if (!err?.response) {
    return 'Unable to connect right now. Check your connection and retry.';
  }
  return 'Unable to load your earnings right now. Please try again.';
}

export function formatLastRefreshedTime(timestamp, now = Date.now()) {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) {
    return '';
  }
  const elapsedMs = Math.max(0, now - timestamp);
  if (elapsedMs < 60_000) return 'Just now';
  if (elapsedMs < 3_600_000) {
    const mins = Math.floor(elapsedMs / 60_000);
    return `${mins}m ago`;
  }
  return new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}
