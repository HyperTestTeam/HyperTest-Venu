import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { money } from '../mocks/productCatalogMockData';
import { sampleEarningsRecords } from '../mocks/sampleEarningsMockData';
import { affiliatePath, ROUTES } from '../DashboardCompat';
import { clearAuthSession } from '../DashboardCompat';
import './earnings-history.css';

const sampleWallet = {
  balance: 420,
  transactions: [{
    id: 'preview-credit',
    type: 'CREDIT',
    description: 'Illustrative sample credit',
    amount: 420,
    balance_after: 420,
    created_at: '2026-11-27T09:00:00+05:30',
  }],
};

function getErrorMessage(error) {
  const data = error?.response?.data;
  return data?.message || data?.detail || 'Unable to load Coupon Coin details. Please try again.';
}

function formatDate(date) {
  if (!date) return '—';
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCoins(amount) {
  return Number(amount || 0).toLocaleString('en-IN');
}

function handleExpiredSession(error, navigate) {
  if (error?.response?.status !== 401) return false;
  clearAuthSession(sessionStorage);
  navigate(ROUTES.login, { replace: true });
  return true;
}

export default function EarningsHistoryPage({
  page,
  channel,
  setChannel,
  period,
  setPeriod,
  demoMode = false,
}) {
  const navigate = useNavigate();
  const [wallet, setWallet] = useState(() => demoMode ? sampleWallet : { balance: 0, transactions: [] });
  const [walletLoading, setWalletLoading] = useState(page === 'earnings' && !demoMode);
  const [walletError, setWalletError] = useState('');

  const loadCouponCoins = () => {
    if (demoMode) {
      setWallet(sampleWallet);
      setWalletError('');
      setWalletLoading(false);
      return Promise.resolve();
    }
    setWalletLoading(true);
    setWalletError('');
    return import('../services/earningsService')
      .then(({ getCouponCoins }) => getCouponCoins())
      .then(response => {
        const data = response?.data || {};
        setWallet({
          balance: data.balance ?? 0,
          transactions: Array.isArray(data.transactions) ? data.transactions : [],
        });
      })
      .catch(error => {
        if (!handleExpiredSession(error, navigate)) setWalletError(getErrorMessage(error));
      })
      .finally(() => setWalletLoading(false));
  };

  useEffect(() => {
    if (page !== 'earnings' || demoMode) return undefined;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return undefined;
        setWalletLoading(true);
        setWalletError('');
        return import('../services/earningsService')
          .then(({ getCouponCoins }) => getCouponCoins());
      })
      .then(response => {
        if (!active || !response) return;
        const data = response?.data || {};
        setWallet({
          balance: data.balance ?? 0,
          transactions: Array.isArray(data.transactions) ? data.transactions : [],
        });
      })
      .catch(error => {
        if (active && !handleExpiredSession(error, navigate)) setWalletError(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setWalletLoading(false);
      });
    return () => {
      active = false;
    };
  }, [demoMode, page, navigate]);

  const records = sampleEarningsRecords.filter(record =>
    (channel === 'all' || record.channel === channel || record.status === channel)
    && (period === 'all' || record.date === '2026-11-27'),
  );
  const isEarnings = page === 'earnings';

  return (
    <>
      <div className="af-page-heading">
        <h1>
          {isEarnings
            ? demoMode ? 'Every share has a story.' : 'My Earnings'
            : page === 'activity'
              ? 'Your sharing activity'
              : 'Where discovery begins'}
        </h1>
        <p>
          {demoMode
            ? 'DEMONSTRATION DATA · Sample commissions and activity below are illustrative only—not verified earnings, clicks, orders or balances. Payouts are not connected.'
            : 'Your Coupon Coin balance and transactions are loaded from your account. Commission history is not currently available.'}
        </p>
      </div>
      {isEarnings && demoMode && (
        <>
          <div className="af-stat-grid">
            {[
              ['Total sample earnings', 2160],
              ['Sample pending', 320],
              ['Sample approved / available', 640],
              ['Sample redeemed', 1200],
            ].map(([label, value]) => (
              <div className="af-panel" key={label}>
                <small>{label}</small>
                <h2>{money(value)}</h2>
                <span className="af-sample-label">Sample only · not verified production data</span>
              </div>
            ))}
          </div>
        </>
      )}
      {isEarnings && (
        <section className="af-panel af-coupon-coins">
          <div className="af-coupon-coins-heading">
            <div>
              <h2>Coupon Coin balance</h2>
              <p>{demoMode ? 'Illustrative sample data only; no account service is connected.' : 'Live server data from your Coupon Coins account.'}</p>
            </div>
            <button type="button" onClick={loadCouponCoins} disabled={walletLoading}>
              {walletLoading ? 'Refreshing…' : demoMode ? 'Refresh sample' : 'Refresh'}
            </button>
          </div>
          {walletLoading ? (
            <p role="status">Loading Coupon Coin details…</p>
          ) : walletError ? (
            <p className="af-coupon-error" role="alert">{walletError}</p>
          ) : (
            <>
              <p className="af-coupon-balance">{formatCoins(wallet.balance)} coins</p>
              <h3>Coupon Coin history</h3>
              {wallet.transactions.length ? (
                <div className="af-table-wrap">
                  <table>
                    <caption>{demoMode ? 'Sample Coupon Coin transactions' : 'Server-reported Coupon Coin transactions'}</caption>
                    <thead>
                      <tr>
                        <th>Transaction</th>
                        <th>Date</th>
                        <th>Coins</th>
                        <th>Balance after</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wallet.transactions.map((item, index) => {
                        const isCredit = item.type === 'CREDIT';
                        return (
                          <tr key={item.id ?? `${item.created_at}-${index}`}>
                            <td>
                              <strong>{isCredit ? 'Coin credit' : 'Coin deduction'}</strong>
                              {item.description && <small className="af-coin-description">{item.description}</small>}
                            </td>
                            <td>{formatDate(item.created_at)}</td>
                            <td className={isCredit ? 'af-coin-credit' : 'af-coin-debit'}>
                              {isCredit ? '+' : '-'}{formatCoins(item.amount)}
                            </td>
                            <td>{formatCoins(item.balance_after)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p>No Coupon Coin transactions found.</p>}
            </>
          )}
        </section>
      )}
      {demoMode && <div className="af-filters">
        <select
          aria-label={`Filter ${isEarnings ? 'sample earnings status' : 'sample history channel'}`}
          value={channel}
          onChange={event => setChannel(event.target.value)}
        >
          <option value="all">All {isEarnings ? 'statuses' : 'channels'}</option>
          {(isEarnings ? ['Pending', 'Approved', 'Redeemed'] : ['WhatsApp', 'Telegram', 'Instagram'])
            .map(status => <option key={status}>{status}</option>)}
        </select>
        <select aria-label="Date range" value={period} onChange={event => setPeriod(event.target.value)}>
          <option value="all">All sample dates</option>
          <option value="today">27 November 2026</option>
        </select>
      </div>}
      {demoMode && page === 'traffic-sources' && (
        <section className="af-panel">
          <h2>Sample clicks by channel</h2>
          {records.map(record => (
            <div className="af-bar-row" key={record.channel}>
              <span>{record.channel}</span>
              <meter min="0" max="50" value={record.clicks}>{record.clicks}</meter>
              <strong>{record.clicks}</strong>
            </div>
          ))}
        </section>
      )}
      {demoMode ? <section className="af-panel af-table-wrap">
        <table>
          <caption>Illustrative {isEarnings ? 'commission' : 'activity'} history · sample data only</caption>
          <thead>
            <tr>
              <th>Date</th><th>Product</th><th>Channel</th>
              <th>{isEarnings ? 'Sample commission' : 'Sample clicks'}</th>
              {page === 'activity' && <><th>Sample orders</th><th>Sample conversion</th></>}
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {records.map(record => (
              <tr key={`${record.date}-${record.channel}`}>
                <td>{record.date}</td>
                <td>{record.product}</td>
                <td>{record.channel}</td>
                <td>{isEarnings ? money(record.amount) : record.clicks}</td>
                {page === 'activity' && (
                  <>
                    <td>{record.orders}</td>
                    <td>{(record.orders / record.clicks * 100).toFixed(1)}%</td>
                  </>
                )}
                <td><span className="af-pill">{record.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!records.length && <p>No sample entries match these filters.</p>}
      </section> : isEarnings && (
        <section className="af-panel" role="status">
          <h2>Commission history unavailable</h2>
          <p>No sample commission history is shown on the authenticated Dashboard.</p>
        </section>
      )}
      <section className="af-panel">
        <h2>{page === 'activity' ? 'Orders & conversions' : 'What happens next?'}</h2>
        <p>
          {page === 'activity'
            ? 'No real orders or conversions are loaded. The order attribution service is required to show your actual activity.'
            : demoMode
              ? 'Real balances, commission history, attribution and redemptions will come from server-authoritative services.'
              : 'Your Coupon Coin balance is server-reported; commission history requires a connected service.'}
        </p>
        <Link to={affiliatePath('learning')}>Understand commission approval →</Link>
      </section>
    </>
  );
}
