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
    raw: null,
    lastUpdatedAt: null,
  };
}

export function rupeesToPaise(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const paise = Math.round(parsed * 100);
  return Number.isSafeInteger(paise) ? paise : null;
}

export function mapEarningsApiToSummary(data, { updatedAt = null } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return getInitialEarningsSummary();
  }

  const totalPaise = rupeesToPaise(data.total_earnings);
  const redeemedPaise = rupeesToPaise(data.withdrawn_balance);
  const approvedPaise = rupeesToPaise(data.available_balance);
  const pendingPaise = rupeesToPaise(data.pending_withdrawal);

  if (totalPaise === null && redeemedPaise === null && approvedPaise === null && pendingPaise === null) {
    return getInitialEarningsSummary();
  }

  return {
    status: 'available',
    totalPaise,
    redeemedPaise,
    approvedPaise,
    pendingPaise,
    raw: {
      total_earnings: data.total_earnings ?? 0,
      available_balance: data.available_balance ?? 0,
      pending_withdrawal: data.pending_withdrawal ?? 0,
      withdrawn_balance: data.withdrawn_balance ?? 0,
    },
    lastUpdatedAt: updatedAt,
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
  const serverMessage = err.response?.data?.message || err.response?.data?.detail || err.response?.data?.error;
  if (typeof serverMessage === 'string' && serverMessage.trim()) {
    return serverMessage;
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
