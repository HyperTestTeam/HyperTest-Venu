import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { MotionArtwork } from '../../Components/Loading/LoadingFeedback';
import { useLocation } from 'react-router-dom';
import { ChartNoAxesCombined, Check, CircleAlert, CircleCheck, CircleX, Clock3, Copy, History, Landmark, ListFilter, ReceiptText, RefreshCw, Smartphone, Ticket, Wallet, WifiOff, X } from 'lucide-react';
import { SelectField } from '../../Components/Form';
import DateRangeFields from '../../Components/Form/DateRangeFields';
import ProductPagination from '../Dashboard/product-catalog/components/ProductPagination';
import { TRANSACTION_DATE_PRESETS, localDateValue, transactionDateRange, transactionFilterError, transactionFilterCount } from './earningsUtils';
import { paginateItems } from '../Dashboard/product-catalog/paginationHelpers';
import API from '../../Services/api';
import { authVersion, readStoredAuthSession, subscribeAuthSession } from '../../Services/authSession';
import { earningsSessionStore } from '../Dashboard/services/earningsSessionStore';
import { clearEarningsReadCache, getCouponCoins, getGeneratedCoupons, getWithdrawals, rememberGeneratedCoupon } from '../Dashboard/services/earningsService';
import AffiliateDialog from '../Dashboard/components/AffiliateDialog';
import '../../Components/Loading/skeleton.css';
import { paiseToDecimal, rupeesToPaise } from '../Dashboard/services/earningsSummaryService';
import { couponGenerationAllowed, filterTransactions, formatDate, formatMoney, maskUpi, newestFirst, statusTone, validateAmount, validateUpi, walletIntegrityState } from './earningsUtils';
import { COUPON_MODAL_TIMINGS, prefersReducedMotion } from './couponCelebrationMotion';
import CouponCopy from './CouponCopy';
import CouponHistoryDialog from './CouponHistoryDialog';
import TransactionHistoryLoading from './TransactionHistoryLoading';
import BalanceLoading from './EarningsSummaryMotion';
import CouponSuccessBurst from './CouponSuccessBurst';
import WithdrawalArtwork from './WithdrawalArtwork';
import { AnimatedCoinCount, CoinStackArtwork, CouponLoadingText, CouponTicketArtwork } from './EarningsRewardArtwork';
import { EARNINGS_LOADING_TIMINGS } from './earningsLoadingMotion';
import './MyEarnings.css';

const coinFormatter = new Intl.NumberFormat('en-IN');
const isCoinCount = value => Number.isSafeInteger(value) && value >= 0;
const coinCount = value => isCoinCount(value) ? coinFormatter.format(value) : '—';
const statusLabel = status => status?.replaceAll('_', ' ').toLowerCase().replace(/^./, letter => letter.toUpperCase()) || 'Not provided';

const EMPTY_RESOURCE = { data: null, loading: true, error: '' };
const METRICS = [
  { label: 'Total earnings', key: 'total_earnings', icon: ChartNoAxesCombined },
  { label: 'Pending commission', key: 'pending_commission', icon: Clock3, tone: 'gold' },
  { label: 'Pending withdrawal', key: 'pending_withdrawal', icon: Landmark, tone: 'processing' },
  { label: 'Withdrawn', key: 'withdrawn_balance', icon: CircleCheck },
];
const unresolved = new Set();
const couponRequests = new Map();

function getCouponRequest(email) {
  const key = `zaylope:coupon-request:${encodeURIComponent(email)}`;
  let requestId = couponRequests.get(key);
  try { requestId ||= sessionStorage.getItem(key); } catch { /* Use the in-memory request. */ }
  requestId ||= crypto.randomUUID();
  couponRequests.set(key, requestId);
  try { sessionStorage.setItem(key, requestId); } catch { /* The in-memory request still supports retries. */ }
  return requestId;
}

function clearCouponRequest(email) {
  const key = `zaylope:coupon-request:${encodeURIComponent(email)}`;
  couponRequests.delete(key);
  try { sessionStorage.removeItem(key); } catch { /* The request remains safe to replay. */ }
}

// Persist only a safety lock, never balances, amounts, destinations or coupon codes.
function lockKey(email, kind) { return `zaylope:unresolved:${encodeURIComponent(email)}:${kind}`; }
function hasLock(email, kind) {
  const key = lockKey(email, kind);
  try { return unresolved.has(key) || sessionStorage.getItem(key) === '1'; } catch { return unresolved.has(key); }
}
function setLock(email, kind, locked) {
  const key = lockKey(email, kind);
  if (locked) unresolved.add(key); else unresolved.delete(key);
  try { if (locked) sessionStorage.setItem(key, '1'); else sessionStorage.removeItem(key); } catch { /* Memory lock remains active. */ }
}
function errorMessage(error, fallback) {
  if ([401, 403].includes(error?.response?.status)) return 'Your session has expired. Please sign in again.';
  const detail = error?.response?.data?.message || error?.response?.data?.error || error?.response?.data?.detail;
  return typeof detail === 'string' && detail.trim() ? detail.trim() : fallback;
}

const readErrors = {
  wallet: 'Unable to load your coin balance. Try again.',
  coupons: 'Unable to load coupon history. Try again.',
  withdrawals: 'Unable to load withdrawals. Try again.',
};

function Status({ status }) {
  const tone = statusTone(status);
  const Icon = { success: CircleCheck, failed: CircleX, pending: Clock3 }[tone];
  return <span className={`ep-status ep-status-${tone}`}>{Icon && <Icon size={14} aria-hidden="true" />}{statusLabel(status)}</span>;
}
function ResourceError({ message, onRetry, offline }) {
  return <div className="ep-error" role="alert"><CircleAlert size={20} aria-hidden="true" /><span>{message}</span><button type="button" onClick={onRetry} disabled={offline}>Try again</button></div>;
}
function KpiMetricCard({ label, icon: Icon, tone, metric, loading, children }) {
  return (
    <div className={`ep-metric${loading ? ' is-loading' : ''}`} data-metric={metric} aria-busy={loading}>
      <div className="ep-metric-heading">
        <span className={`ep-icon-tile ${tone ? `ep-icon-${tone}` : ''}`.trim()}>
          <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <dt>{label}</dt>
      </div>
      <dd>{children}</dd>
    </div>
  );
}

export default function MyEarnings({ demoMode = false }) {
  const version = useSyncExternalStore(subscribeAuthSession, authVersion, () => '');
  const { token, email } = readStoredAuthSession();
  const location = useLocation();
  // The outlet's demoMode configures affiliate links, not financial data.
  const financialPreview = demoMode && location.pathname.startsWith('/dashboard-preview');
  return <EarningsPage key={`${version}:${email}:${financialPreview}`} token={token} email={email} demoMode={financialPreview} />;
}

function EarningsPage({ token, email, demoMode }) {
  const [summaryState, setSummaryState] = useState(() => earningsSessionStore.getEarningsState({ token, email }));
  const [resources, setResources] = useState(() => {
    const initial = { ...EMPTY_RESOURCE, loading: Boolean(token) && !demoMode };
    return { wallet: initial, withdrawals: initial, coupons: initial };
  });
  const [online, setOnline] = useState(() => navigator.onLine);
  const [tab, setTab] = useState('withdrawals');
  const [dialog, setDialog] = useState(false);
  const [couponBusy, setCouponBusy] = useState(false);
  const couponGenerateButton = useRef(null);
  const withdrawButtonRef = useRef(null);
  const coinsCardRef = useRef(null);
  const revealTimerRef = useRef(0);
  const postGenBalanceRef = useRef(null);
  const balanceSeqRef = useRef(0);
  const [couponError, setCouponError] = useState('');
  const [couponDialog, setCouponDialog] = useState('');
  const [couponResult, setCouponResult] = useState(null);
  const [couponRevealing, setCouponRevealing] = useState(false);
  const [balanceTransition, setBalanceTransition] = useState(null);
  const [cardInView, setCardInView] = useState(true);
  const [docHidden, setDocHidden] = useState(() => (typeof document !== 'undefined' ? document.hidden : false));
  const [historyRevision, setHistoryRevision] = useState(0);
  const couponRevision = useRef(0);
  const couponCelebrationSeq = useRef(0);
  const legacyCouponLock = hasLock(email, 'coupon');
  const [locks, setLocks] = useState(() => ({ withdrawal: hasLock(email, 'withdrawal') }));
  const live = useRef(false), flights = useRef(new Map()), couponFlight = useRef(false);
  const refreshFlight = useRef(null);
  const version = authVersion();
  const current = useCallback(() => live.current && version === authVersion(), [version]);
  const closeDialog = useCallback(() => {
    setDialog(false);
    if (window.history.state?.earningsDialog) window.history.back();
  }, []);
  const viewWithdrawalHistory = useCallback(() => {
    setTab('withdrawals');
    closeDialog();
    window.requestAnimationFrame(() => {
      document.getElementById('ep-history-title')?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  }, [closeDialog]);
  const openDialog = () => {
    window.history.pushState({ ...window.history.state, earningsDialog: true }, '', window.location.href);
    setDialog(true);
  };
  const updateLock = useCallback((kind, value) => {
    setLock(email, kind, value);
    if (current()) setLocks(previous => ({ ...previous, [kind]: value }));
  }, [email, current]);
  const load = useCallback((kind, force = false) => {
    if (!current() || !token || demoMode || !navigator.onLine) return Promise.resolve();
    if (flights.current.has(kind)) return flights.current.get(kind);
    if (kind !== 'earnings') setResources(previous => ({ ...previous, [kind]: { ...previous[kind], loading: true, error: '' } }));
    const revision = couponRevision.current;
    const isCurrentRead = () => current() && (kind !== 'coupons' || revision === couponRevision.current);
    const work = async () => {
      try {
        if (kind === 'earnings') { await earningsSessionStore.loadEarnings({ token, email, force }); return; }
        const response = await (kind === 'wallet' ? getCouponCoins({ force }) : kind === 'withdrawals' ? getWithdrawals({ sync: force }) : getGeneratedCoupons({ force }));
        const data = response.data;
        if (data?.success === false || (kind === 'wallet' ? !isCoinCount(data?.balance) || !Array.isArray(data.transactions) : !Array.isArray(data?.[kind]))) throw new Error('Invalid response');
        if (isCurrentRead()) {
          if (kind === 'wallet' && postGenBalanceRef.current !== null) {
            const previousConfirmed = postGenBalanceRef.current;
            postGenBalanceRef.current = null;
            if (previousConfirmed !== data.balance) {
              balanceSeqRef.current += 1;
              setBalanceTransition({ from: previousConfirmed, to: data.balance, id: balanceSeqRef.current });
            }
          }
          setResources(previous => ({ ...previous, [kind]: { data, loading: false, error: '' } }));
        }
      } catch (error) {
        if (isCurrentRead() && kind !== 'earnings') {
          if (kind === 'wallet') postGenBalanceRef.current = null;
          setResources(previous => ({ ...previous, [kind]: { ...previous[kind], loading: false, error: errorMessage(error, readErrors[kind]) } }));
        }
      }
    };
    const promise = work().finally(() => {
      if (flights.current.get(kind) !== promise) return;
      flights.current.delete(kind);
      // Coupon generation can invalidate a read while it is in flight. The
      // stale response is intentionally ignored, but its loading state still
      // needs to settle before the authoritative post-mutation read begins.
      if (kind === 'coupons' && current() && revision !== couponRevision.current) {
        setResources(previous => previous.coupons.loading
          ? { ...previous, coupons: { ...previous.coupons, loading: false } }
          : previous);
      }
    });
    flights.current.set(kind, promise);
    return promise;
  }, [token, email, demoMode, current]);
  const refresh = useCallback(() => {
    if (refreshFlight.current) return refreshFlight.current;
    const work = Promise.allSettled(['earnings', 'wallet', 'withdrawals', 'coupons'].map(kind => load(kind, true)));
    refreshFlight.current = work;
    void work.finally(() => { if (refreshFlight.current === work) refreshFlight.current = null; });
    return work;
  }, [load]);
  useEffect(() => {
    live.current = true;
    try { sessionStorage.removeItem('zaylopeEarningsCache'); } catch { /* Retire legacy persistent balances without reading them. */ }
    const unsubscribe = earningsSessionStore.subscribe(() => {
      if (current()) setSummaryState(earningsSessionStore.getEarningsState({ token, email }));
    });
    void Promise.resolve().then(() => {
      if (current()) for (const kind of ['earnings', 'wallet', 'withdrawals', 'coupons']) void load(kind);
    });
    const reconnect = () => { setOnline(true); clearEarningsReadCache(); void refresh(); };
    const disconnect = () => setOnline(false);
    const back = () => setDialog(false);
    const onVisibility = () => setDocHidden(document.hidden);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnect);
    window.addEventListener('popstate', back);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      live.current = false;
      window.clearTimeout(revealTimerRef.current);
      postGenBalanceRef.current = null;
      unsubscribe();
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', disconnect);
      window.removeEventListener('popstate', back);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [token, email, current, load, refresh]);
  const refreshAfterWithdrawal = async () => {
    // A read started before the mutation must finish before the authoritative refresh.
    await Promise.allSettled([flights.current.get('earnings'), flights.current.get('withdrawals')]);
    if (current()) await Promise.allSettled([load('withdrawals', true), load('earnings', true)]);
  };

  const summary = summaryState.summary?.raw;
  const hasSummary = Boolean(summary);
  const unavailable = demoMode || !token || !online || !hasSummary;
  const loading = online && !hasSummary && !summaryState.error && Boolean(token) && !demoMode;
  const refreshing = Boolean(summaryState.refreshing);
  const balance = summary?.available_balance;
  const confirmedBalance = unavailable || refreshing || summaryState.error ? null : balance;
  const canWithdraw = !unavailable && !refreshing && !summaryState.error && Number(balance) > 0 && !locks.withdrawal && !demoMode;
  const busy = !demoMode && Boolean(token) && (refreshing || Object.values(resources).some(resource => resource.loading));
  const wallet = resources.wallet, coupon = resources.coupons;
  const coinBalance = wallet.data?.balance;
  const walletIntegrity = walletIntegrityState(wallet.data);
  const walletPending = Boolean(wallet.loading && online && token && !demoMode);
  const couponPending = Boolean(coupon.loading && online && token && !demoMode);
  const showCoinCollection = walletPending;
  const showCouponReadScan = couponPending;
  const couponScanning = Boolean(couponBusy || showCouponReadScan);
  const motionPaused = !cardInView || docHidden;
  const clearBalanceTransition = useCallback(() => setBalanceTransition(null), []);
  const generation = coupon.data?.generation;
  const generationDenied = generation?.eligible === false;
  const generationMessage = generationDenied
    ? (generation.message || 'Your account is not currently eligible to generate a coupon.')
    : '';
  // Eligibility metadata is optional in the existing API; the POST remains authoritative.
  const canGenerate = Boolean(token) && online && !demoMode && !legacyCouponLock &&
    couponGenerationAllowed(generation);
  const coupons = useMemo(() => newestFirst(coupon.data?.coupons ?? []), [coupon.data?.coupons]);
  const latestCoupon = coupons[0];
  const walletNeedsReview = walletIntegrity === 'review_required';
  const walletIntegrityUnknown = wallet.data != null && walletIntegrity === 'unknown';
  function amountValue(value) {
    if (loading) return <CouponLoadingText>Loading</CouponLoadingText>;
    if (unavailable) return '—';

    const segments = formatMoney(value).split(',');
    return segments.map((segment, index) => <Fragment key={index}>
      {index > 0 && <wbr />}{segment}{index < segments.length - 1 && ','}
    </Fragment>);
  }
  const withdrawalReason = loading ? '' : !online
    ? 'Reconnect to request a withdrawal.'
    : locks.withdrawal
      ? 'A previous withdrawal needs confirmation. Check withdrawal history before trying again.'
      : unavailable || balance == null
        ? 'Withdrawal balance unavailable.'
        : summaryState.error
          ? 'Balance could not be refreshed. Try again before withdrawing.'
          : refreshing
            ? 'Checking your latest balance…'
            : Number(balance) <= 0
              ? 'No withdrawable balance yet.'
              : '';

  async function generateCoupon() {
    if (couponFlight.current || !current() || !canGenerate || !navigator.onLine) return;
    couponFlight.current = true;
    const preGenBalance = isCoinCount(wallet.data?.balance) ? wallet.data.balance : null;
    setCouponBusy(true);
    setCouponError('');
    setCouponRevealing(false);
    window.clearTimeout(revealTimerRef.current);
    try {
      const idempotencyKey = getCouponRequest(email);
      const response = await API.post('registrations/coupons/generate/', { idempotency_key: idempotencyKey }, { timeout: 25000 });
      const data = response.data;
      if (data?.success === false) {
        throw Object.assign(new Error(data.message || 'Unable to generate a coupon.'), {
          response: { status: response.status, data },
        });
      }
      if (!data?.success || !data.coupon?.coupon_code) throw new Error('Coupon creation could not be confirmed.');
      clearCouponRequest(email);
      rememberGeneratedCoupon(data.coupon);
      if (!current()) return;
      couponRevision.current += 1;
      couponCelebrationSeq.current += 1;
      postGenBalanceRef.current = preGenBalance;
      setHistoryRevision(couponRevision.current);
      setCouponResult({ coupon: data.coupon, celebrationId: couponCelebrationSeq.current });
      setCouponError('');
      setCouponRevealing(true);
      revealTimerRef.current = window.setTimeout(() => {
        if (current()) setCouponRevealing(false);
      }, EARNINGS_LOADING_TIMINGS.couponRevealMs);
      setCouponDialog('success');
      setResources(previous => ({
        ...previous,
        coupons: {
          ...previous.coupons,
          data: {
            ...previous.coupons.data,
            coupons: [data.coupon, ...(previous.coupons.data?.coupons || []).filter(item => item.id !== data.coupon.id)],
          },
        },
      }));
      // Revalidate after any pre-mutation reads settle. The confirmed response
      // stays in the shared coupon cache until the backend history contains it.
      const pendingReads = ['coupons', 'wallet'].map(kind => flights.current.get(kind)).filter(Boolean);
      const revalidate = () => {
        if (current()) void Promise.allSettled(['coupons', 'wallet'].map(kind => load(kind, true)));
      };
      if (pendingReads.length) void Promise.allSettled(pendingReads).then(revalidate);
      else revalidate();
    } catch (error) {
      postGenBalanceRef.current = null;
      if (current()) setCouponError(error.response
        ? errorMessage(error, 'Unable to generate a coupon right now. You can retry this request.')
        : 'Coupon creation could not be confirmed. Retry to check the same request.');
    } finally {
      couponFlight.current = false;
      if (current()) setCouponBusy(false);
    }
  }

  useEffect(() => {
    const el = coinsCardRef.current;
    if (!el || typeof IntersectionObserver !== 'function') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => setCardInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <div className="z-my-earnings ep-page">
    <header className="ep-heading">
      <h1>My Earnings</h1>
      <div className="ep-refresh">
        <button type="button" className="ep-button" onClick={refresh} disabled={busy || !online || !token || demoMode}
          aria-label="Refresh" title="Refresh earnings" aria-busy={busy && online}>
          <RefreshCw className={busy && online ? 'ep-spinning' : undefined} size={16} strokeWidth={1.85} aria-hidden="true" />
          Refresh
        </button>
        <span className="ep-sr" role="status">{busy && online ? 'Refreshing earnings' : ''}</span>
      </div>
    </header>
    {!online && <p className="ep-notice" role="status"><WifiOff size={18} aria-hidden="true" />You’re offline. Balances are hidden and financial actions are unavailable until you reconnect.</p>}
    {(!token || demoMode) && <p className="ep-notice">{demoMode ? 'Preview only. Sign in to view your actual earnings.' : 'Sign in to view your earnings.'}</p>}
    <section aria-labelledby="ep-summary" className="ep-summary-section">
      <h2 id="ep-summary" className="ep-sr">Earnings summary</h2>
      <div className="ep-overview">
        <div className="ep-available">
          <div>
            <div className="ep-label">{!loading && <Wallet size={18} strokeWidth={1.75} aria-hidden="true" />}Available balance</div>
            <strong className="ep-amount">{loading ? <BalanceLoading /> : amountValue(balance)}</strong>
          </div>
          <div className="ep-available-actions">
            <button ref={withdrawButtonRef} className="ep-button ep-withdraw-button" type="button" onClick={openDialog} disabled={!canWithdraw}
              aria-describedby={withdrawalReason ? 'ep-withdraw-reason' : undefined}>Withdraw</button>
            <p id="ep-withdraw-reason" aria-hidden={withdrawalReason ? undefined : true}>{withdrawalReason || '\u00a0'}</p>
          </div>
        </div>
        <dl className="ep-metrics">{METRICS.map(({ label, key, icon, tone }) => (
          <KpiMetricCard key={key} label={label} icon={icon} tone={tone} metric={key} loading={loading}>
            {key === 'pending_commission' && !loading && (unavailable || summary?.[key] == null)
              ? <span className="ep-metric-unavailable"><span aria-hidden="true">—</span><span className="ep-metric-note">Data unavailable</span><span className="ep-sr">Pending commission unavailable from the earnings service.</span></span>
              : amountValue(summary?.[key])}
          </KpiMetricCard>
        ))}</dl>
      </div>
      {summaryState.error && <ResourceError message={summaryState.error} onRetry={() => load('earnings', true)} offline={!online} />}
    </section>
    <section ref={coinsCardRef} className="ep-panel ep-coins" aria-labelledby="ep-coins-title">
      <div className="ep-coin-overview">
        <CoinStackArtwork loading={showCoinCollection} paused={motionPaused} />
        <div><h2 id="ep-coins-title">Coupon Coins</h2>
          <strong className={`ep-coin-amount${!wallet.loading && !wallet.error && online && coinBalance != null ? ' ep-value-reveal' : ''}`} aria-busy={walletPending}>{walletPending && !wallet.data ? <CouponLoadingText>Loading coins</CouponLoadingText> : <Fragment key="coin-loaded">
            {coinBalance == null ? '—' : (
              <AnimatedCoinCount
                key={balanceTransition ? `t-${balanceTransition.id}` : `s-${coinBalance}`}
                value={coinBalance}
                transition={balanceTransition}
                formatter={coinCount}
                onComplete={clearBalanceTransition}
              />
            )}<span> coins</span>
          </Fragment>}</strong>
          {walletNeedsReview && <p id="ep-coupon-wallet-warning" className="ep-balance-status" role="status"><CircleAlert size={14} aria-hidden="true" />Balance needs review</p>}
          {walletIntegrityUnknown && <p id="ep-coupon-wallet-unknown" className="ep-balance-status" role="status">Balance integrity unavailable</p>}
        </div>
      </div>
      <div className="ep-coupon-action">
        <button ref={couponGenerateButton} type="button" className="ep-button ep-primary ep-generate-coupon"
          disabled={!canGenerate || couponBusy}
          aria-busy={couponBusy}
          aria-describedby={[generationDenied && 'ep-coupon-ineligible', walletNeedsReview && 'ep-coupon-wallet-warning', walletIntegrityUnknown && 'ep-coupon-wallet-unknown', couponError && 'ep-coupon-generation-error'].filter(Boolean).join(' ') || undefined}
          onClick={generateCoupon}>
          <span className="ep-generate-size" aria-hidden="true">Generating coupon...</span>
          <span className="ep-generate-content">{couponBusy
            ? <CouponLoadingText>Generating coupon</CouponLoadingText>
            : <><Ticket size={20} strokeWidth={1.75} aria-hidden="true" />{couponError ? 'Retry' : 'Generate Coupon'}</>}</span>
        </button>
      </div>
      {couponError && <p id="ep-coupon-generation-error" className="ep-error ep-coupon-error" role="alert"><CircleAlert size={18} aria-hidden="true" />{couponError}</p>}
      {wallet.error && tab !== 'coins' && <ResourceError message={wallet.error} onRetry={() => load('wallet', true)} offline={!online} />}
      {coupon.error && couponDialog !== 'history' && <div id="ep-coupon-history-error" className="ep-coupon-error">
        <ResourceError message={coupon.error} onRetry={() => load('coupons', true)} offline={!online} />
      </div>}
      {generationDenied && <p id="ep-coupon-ineligible" className="ep-small" role="status">{generationMessage}</p>}
      {token && !demoMode && <div className={`ep-coupon-result${(latestCoupon?.coupon_code || (coupon.loading && !coupon.data)) && online ? '' : ' ep-coupon-result-empty'}`} aria-busy={couponPending || couponBusy}>
        {latestCoupon?.coupon_code && online ? <div className="ep-coupon-code">
          <CouponTicketArtwork scanning={couponScanning} revealing={couponRevealing} paused={motionPaused} />
          <div><span>Latest generated coupon{latestCoupon.is_used || latestCoupon.status === 'EXPIRED' ? ' (Expired)' : ''}</span><code key={latestCoupon.id} className="ep-value-reveal">{latestCoupon.coupon_code}</code></div>
        </div> : coupon.loading && !coupon.data && online ? <div className="ep-coupon-code">
          <CouponTicketArtwork scanning={showCouponReadScan} paused={motionPaused} />
          <div><span>Latest generated coupon</span><CouponLoadingText>Loading coupon</CouponLoadingText></div>
        </div> : coupon.data && !coupon.error && online ? <p className="ep-coupon-empty">No coupon generated yet</p> : <span />}
        <div className="ep-coupon-buttons">
          {latestCoupon?.coupon_code && online && !(latestCoupon.is_used || latestCoupon.status === 'EXPIRED') ? (
            <CouponCopy key={latestCoupon.id} code={latestCoupon.coupon_code} />
          ) : coupon.loading && !coupon.data && online ? (
            <div className="ep-copy">
              <button className="ep-button" type="button" disabled aria-label="Copy coupon code">
                <Copy size={20} strokeWidth={1.75} aria-hidden="true" />
                Copy
              </button>
            </div>
          ) : null}
          <button className="ep-button" type="button" onClick={() => {
            setCouponDialog('history');
            void load('coupons', true);
          }}>
            <History size={20} strokeWidth={1.75} aria-hidden="true" />Coupon History
          </button>
        </div>
      </div>}
    </section>
    <TransactionHistory tab={tab} setTab={setTab} withdrawals={resources.withdrawals} wallet={wallet} load={load} online={online} preview={demoMode || !token} />
    {couponDialog === 'success' && couponResult && <CouponDialog
      result={couponResult}
      returnFocusRef={couponGenerateButton}
      onClose={() => setCouponDialog('')}
    />}
    {couponDialog === 'history' && <CouponHistoryDialog
      resource={coupon}
      coupons={coupons}
      revision={historyRevision}
      online={online}
      onRetry={() => load('coupons', true)}
      onClose={() => setCouponDialog('')}
    />}
    {dialog && <WithdrawalDialog
      balance={confirmedBalance}
      online={online}
      onClose={closeDialog}
      onViewHistory={viewWithdrawalHistory}
      restoreFocusTo={withdrawButtonRef}
      current={current}
      email={email}
      locked={locks.withdrawal}
      updateLock={updateLock}
      onRefresh={refreshAfterWithdrawal}
    />}
  </div>;
}

function CouponDialog({ result, onClose, returnFocusRef }) {
  const resultHeading = useRef(null);
  const [closing, setClosing] = useState(false);
  const coupon = result?.coupon ?? result;
  const celebrationId = result?.celebrationId ?? coupon?.id ?? coupon?.coupon_code ?? 'coupon';

  useEffect(() => {
    if (coupon) resultHeading.current?.focus();
  }, [coupon]);

  useEffect(() => {
    if (!closing) return undefined;
    const exitTimer = setTimeout(onClose, COUPON_MODAL_TIMINGS.modalExitMs);
    return () => clearTimeout(exitTimer);
  }, [closing, onClose]);

  const dismiss = useCallback(() => {
    if (closing) return;
    if (prefersReducedMotion()) {
      onClose();
      return;
    }
    setClosing(true);
  }, [closing, onClose]);

  const dialogClassName = `ep-coupon-dialog ep-coupon-success-dialog${closing ? ' is-closing' : ''}`;

  return <AffiliateDialog title="Coupon generated!" hideTitle className={dialogClassName} onClose={dismiss} restoreFocusTo={returnFocusRef}>
    {titleId => <>
      <div className="ep-success-mark-wrap">
        <CouponSuccessBurst key={celebrationId} closing={closing} />
        <span className="ep-icon-tile ep-icon-success" aria-hidden="true">
          <svg className="ep-check-svg" width="30" height="30" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
            <path
              className="ep-check-path"
              d="M8 12.4L10.9 15.2L16.2 9.4"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
      <h2 id={titleId} ref={resultHeading} tabIndex={-1}>Coupon generated!</h2>
      <p className="ep-small" role="status">Your new coupon is ready to copy.</p>
      <div className="ep-generated-coupon">
        <div className="ep-generated-coupon-info"><span>Your coupon code</span><code>{coupon.coupon_code}</code></div>
        <CouponCopy code={coupon.coupon_code} label="Copy generated coupon code" />
      </div>
      <div className="ep-dialog-actions">
        <button className="ep-button ep-primary" type="button" onClick={dismiss}>Done</button>
      </div>
    </>}
  </AffiliateDialog>;
}

const WITHDRAW_STEPS = [
  { id: 1, label: 'Amount' },
  { id: 2, label: 'Payment' },
  { id: 3, label: 'Review' },
];

function withdrawalResultState(status) {
  const normalized = typeof status === 'string' ? status.trim().toUpperCase() : '';
  if (normalized === 'SUCCESS' || normalized === 'COMPLETED') return 'completed';
  if (normalized === 'FAILED' || normalized === 'REJECTED') return 'failed';
  return 'processing';
}

function WithdrawalDialog({ balance, online, onClose, onViewHistory, restoreFocusTo, current, email, locked, updateLock, onRefresh }) {
  const [step, setStep] = useState(1), [amount, setAmount] = useState(''), [method, setMethod] = useState('UPI'), [upi, setUpi] = useState('');
  const [error, setError] = useState(''), [result, setResult] = useState(null), [busy, setBusy] = useState(false);
  const flight = useRef(false), requestKey = useRef(null), heading = useRef(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [step, result]);
  const close = () => { if (!flight.current || result) onClose(); };
  const amountError = () => balance == null ? 'Wait for a confirmed withdrawal balance.' : validateAmount(amount, balance);
  const availablePaise = balance != null ? rupeesToPaise(balance) : null;
  const canWithdrawAll = online && availablePaise !== null && availablePaise > 0 && !locked && !busy;
  const resultState = result ? withdrawalResultState(result.status) : null;
  const withdrawAll = () => {
    if (!canWithdrawAll) return;
    setAmount(paiseToDecimal(availablePaise));
    setError('');
  };
  function next(event) {
    event.preventDefault();
    const message = amountError() || (step === 2 ? validateUpi(upi.trim()) : '');
    setError(message);
    if (!message) setStep(previous => previous + 1);
  }
  async function confirm() {
    if (flight.current || hasLock(email, 'withdrawal') || !navigator.onLine) return;
    const message = amountError() || validateUpi(upi.trim());
    if (message || method !== 'UPI') { setError(message || 'Select an available payment method.'); return; }
    flight.current = true; setBusy(true); setError(''); updateLock('withdrawal', true);
    let confirmed = false;
    const accept = data => {
      if (!data?.withdrawal?.status) return false;
      confirmed = true;
      updateLock('withdrawal', false);
      if (current()) { setResult(data.withdrawal); setStep(4); }
      return true;
    };
    try {
      requestKey.current ||= crypto.randomUUID();
      const { data } = await API.post('registrations/withdrawals/', {
        amount: paiseToDecimal(rupeesToPaise(amount)),
        payment_method: method,
        upi_id: upi.trim(),
        idempotency_key: requestKey.current,
      }, { timeout: 25000 });
      if (!accept(data)) throw new Error('Missing confirmed request status');
    } catch (failure) {
      if (!accept(failure.response?.data) && current()) {
        const status = failure.response?.status;
        const rejected = status >= 400 && status < 500 && status !== 408;
        confirmed = rejected;
        if (rejected) requestKey.current = null;
        setError(rejected
          ? errorMessage(failure, 'This withdrawal could not be accepted. Check your details and available balance.')
          : 'We could not confirm this request yet. Do not submit again — check Withdrawal History to verify its status.');
      }
    } finally {
      if (current()) await onRefresh();
      if (confirmed) updateLock('withdrawal', false);
      flight.current = false;
      if (current()) setBusy(false);
    }
  }
  return <AffiliateDialog
    title="Withdraw earnings"
    hideTitle
    closeIcon={<X size={20} strokeWidth={1.75} aria-hidden="true" />}
    closeLabel="Close withdrawal modal"
    restoreFocusTo={restoreFocusTo}
    className={`ep-withdraw-dialog${busy ? ' is-submitting' : ''}`}
    onClose={close}
  >
    {titleId => <div className="ep-withdraw-shell">
      <header className="ep-withdraw-header">
        <span className="ep-withdraw-header-icon" aria-hidden="true">
          <Wallet size={20} strokeWidth={1.85} />
        </span>
        <div className="ep-withdraw-header-copy">
          <h2 id={titleId}>Withdraw earnings</h2>
          <p>Transfer your available balance via UPI.</p>
        </div>
      </header>

      {!result && (
        <ol className="ep-withdraw-stepper" aria-label="Withdrawal steps">
          {WITHDRAW_STEPS.map(({ id, label }, index) => {
            const state = step > id ? 'complete' : step === id ? 'current' : 'upcoming';
            return <li key={id} className={`is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              <span className="ep-withdraw-step-dot" aria-hidden="true">
                {state === 'complete' ? <Check size={12} strokeWidth={2.5} /> : id}
              </span>
              <span className="ep-withdraw-step-label">{label}</span>
              {index < WITHDRAW_STEPS.length - 1 && <span className="ep-withdraw-step-line" aria-hidden="true" />}
            </li>;
          })}
        </ol>
      )}

      {!online && <p className="ep-notice" role="status"><WifiOff size={18} aria-hidden="true" />Reconnect to continue. Your request will never be queued or replayed.</p>}

      {result ? (
        <div className={`ep-receipt is-${resultState}`} role="status" aria-live="polite">
          {resultState === 'failed' ? (
            <span className="ep-withdraw-result-error" aria-hidden="true">
              <CircleX size={40} strokeWidth={1.75} />
            </span>
          ) : (
            <WithdrawalArtwork state={resultState} />
          )}
          <h3 tabIndex={-1} ref={heading}>
            {resultState === 'completed' ? 'Withdrawal completed' : resultState === 'failed' ? 'Withdrawal failed' : 'Request submitted'}
          </h3>
          <p className="ep-withdraw-result-message">
            {resultState === 'completed'
              ? 'Your withdrawal payout has been confirmed.'
              : resultState === 'failed'
                ? 'This withdrawal request could not be completed. Review your details or check Withdrawal History.'
                : 'Your withdrawal request is being processed. You can track its status in Withdrawal History.'}
          </p>
          <div className="ep-withdraw-result-status">
            <Status status={result.status} />
          </div>
          <dl className="ep-withdraw-summary">
            <dt>Amount</dt>
            <dd className="ep-withdraw-summary-amount">{formatMoney(result.amount)}</dd>
            {result.id != null && <><dt>Request ID</dt><dd>#{result.id}</dd></>}
            <dt>Payment method</dt>
            <dd>{result.payment_method === 'BANK' ? 'Bank account' : result.payment_method || 'UPI'}</dd>
            {result.payout_reference && <><dt>Reference</dt><dd>{result.payout_reference}</dd></>}
          </dl>
          <div className="ep-dialog-actions ep-withdraw-result-actions">
            {onViewHistory && <button type="button" className="ep-button" onClick={onViewHistory}>
              <History size={18} strokeWidth={1.75} aria-hidden="true" />Withdrawal History
            </button>}
            <button type="button" className="ep-button ep-primary" onClick={close}>Done</button>
          </div>
        </div>
      ) : (
        <form onSubmit={step < 3 ? next : event => { event.preventDefault(); void confirm(); }} noValidate>
          <h3 className="ep-sr" tabIndex={-1} ref={heading}>
            {`Step ${step} of 3 · ${step === 1 ? 'Amount' : step === 2 ? 'Payment method' : 'Review request'}`}
          </h3>

          {step === 1 && (
            <div className="ep-withdraw-step">
              <div className="ep-withdraw-balance-card">
                <div>
                  <span className="ep-withdraw-balance-label">Available balance</span>
                  <strong className="ep-withdraw-balance-value">{online && balance != null ? formatMoney(balance) : 'Unavailable'}</strong>
                </div>
                {canWithdrawAll && (
                  <button type="button" className="ep-withdraw-all" onClick={withdrawAll}>Withdraw all</button>
                )}
              </div>
              <div className="ep-withdraw-field">
                <label htmlFor="ep-amount">Withdrawal amount (INR)</label>
                <div className={`ep-withdraw-amount-wrap${error ? ' is-invalid' : ''}`}>
                  <span className="ep-withdraw-currency" aria-hidden="true">₹</span>
                  <input
                    id="ep-amount"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={amount}
                    onChange={event => { setAmount(event.target.value); if (error) setError(''); }}
                    aria-invalid={Boolean(error)}
                    aria-describedby="ep-amount-help ep-withdraw-error"
                    autoFocus
                  />
                </div>
                <p id="ep-amount-help" className="ep-small">Enter an amount up to your available balance (up to two decimal places).</p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="ep-withdraw-step">
              <fieldset className="ep-withdraw-methods">
                <legend>Select payment method</legend>
                <label className={`ep-method-card${method === 'UPI' ? ' is-selected' : ''}`}>
                  <input type="radio" name="payment-method" value="UPI" checked={method === 'UPI'} onChange={() => setMethod('UPI')} className="ep-sr" />
                  <span className="ep-method-icon" aria-hidden="true"><Smartphone size={20} strokeWidth={1.85} /></span>
                  <span className="ep-method-copy">
                    <strong>UPI</strong>
                    <span>Transfer to your UPI ID</span>
                  </span>
                  <span className="ep-method-check" aria-hidden="true">{method === 'UPI' && <Check size={14} strokeWidth={2.5} />}</span>
                </label>
                <label className="ep-method-card is-disabled" aria-disabled="true">
                  <input type="radio" name="payment-method" value="BANK" disabled checked={method === 'BANK'} onChange={() => setMethod('BANK')} className="ep-sr" />
                  <span className="ep-method-icon" aria-hidden="true"><Landmark size={20} strokeWidth={1.85} /></span>
                  <span className="ep-method-copy">
                    <strong>Bank account</strong>
                    <span>Currently unavailable</span>
                  </span>
                </label>
              </fieldset>
              <div className="ep-withdraw-field">
                <label htmlFor="ep-upi">UPI ID</label>
                <input
                  id="ep-upi"
                  className={error ? 'is-invalid' : undefined}
                  value={upi}
                  onChange={event => { setUpi(event.target.value); if (error) setError(''); }}
                  placeholder="name@bank"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="off"
                  maxLength={100}
                  aria-describedby="ep-withdraw-error"
                  aria-invalid={Boolean(error)}
                  autoFocus
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="ep-withdraw-step ep-withdraw-review">
              <WithdrawalArtwork state="review" />
              <div className="ep-withdraw-review-amount">
                <span>Withdrawal amount</span>
                <strong>{formatMoney(amount)}</strong>
              </div>
              {busy && (
                <div className="ep-withdraw-transit" role="status" aria-live="polite">
                  <span className="ep-withdraw-transit-track" aria-hidden="true"><span /></span>
                  <span>Submitting withdrawal request…</span>
                </div>
              )}
              <dl className="ep-withdraw-summary">
                <dt>Payment method</dt>
                <dd>UPI</dd>
                <dt>Destination</dt>
                <dd>{maskUpi(upi.trim())}</dd>
              </dl>
              <p className="ep-withdraw-review-note">Please confirm your withdrawal details before submitting.</p>
            </div>
          )}

          <p id="ep-withdraw-error" role="alert" className={error ? 'ep-error ep-withdraw-error' : 'ep-sr'}>
            {error && <CircleAlert size={18} aria-hidden="true" />}
            {error}
          </p>
          {locked && !busy && <p className="ep-notice"><CircleAlert size={18} aria-hidden="true" />A previous request needs confirmation. Close this dialog and check Withdrawal History before trying again.</p>}

          <div className="ep-dialog-actions ep-withdraw-actions">
            {step > 1 && <button className="ep-button" type="button" disabled={busy || locked} onClick={() => { setError(''); setStep(previous => previous - 1); }}>Back</button>}
            <button className="ep-button ep-primary" type="submit" disabled={!online || busy || locked} aria-busy={busy}>
              {busy
                ? <><span className="ep-btn-spinner" aria-hidden="true" />Submitting…</>
                : step === 3 ? 'Confirm withdrawal' : 'Continue'}
            </button>
          </div>
        </form>
      )}
    </div>}
  </AffiliateDialog>;
}

const EMPTY_FILTERS = { from: '', to: '', type: '', status: '', preset: 'all' };
const COIN_TYPES = ['CREDIT', 'DEBIT'];
const WITHDRAWAL_TYPES = ['UPI', 'BANK'];
const WITHDRAWAL_STATUSES = ['PENDING', 'APPROVED', 'PROCESSING', 'SUCCESS', 'FAILED', 'REJECTED'];
const selectOptions = values => values.map(value => ({
  value, label: value === 'BANK' ? 'Bank account' : value === 'UPI' ? 'UPI' : statusLabel(value),
}));

export function TransactionHistory({ tab, setTab, withdrawals, wallet, load, online, preview }) {
  const [pages, setPages] = useState({ withdrawals: 1, coins: 1 });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [drafts, setDrafts] = useState({});
  const [applied, setApplied] = useState({});
  const resource = tab === 'withdrawals' ? withdrawals : wallet;
  const items = useMemo(() => newestFirst((tab === 'withdrawals' ? resource.data?.withdrawals : resource.data?.transactions) || []), [resource.data, tab]);
  const draft = drafts[tab] || EMPTY_FILTERS;
  const filters = applied[tab] || EMPTY_FILTERS;
  const activeCount = transactionFilterCount(filters);
  const rangeError = transactionFilterError(draft);
  const invalidRange = Boolean(rangeError);
  const matching = useMemo(() => filterTransactions(items, filters, tab), [items, filters, tab]);
  const { items: rows, totalPages, currentPage: page } = paginateItems(matching, pages[tab], 10);

  if (!resource.loading && pages[tab] !== page) {
    setPages(previous => ({ ...previous, [tab]: page }));
  }

  function changeDraft(next) {
    setDrafts(previous => ({ ...previous, [tab]: next }));
  }

  function applyFilters(next, reset = false) {
    if (transactionFilterError(next)) return;
    if (reset) changeDraft(next);
    setApplied(previous => ({ ...previous, [tab]: next }));
    setPages(previous => ({ ...previous, [tab]: 1 }));
  }

  function choosePreset(preset) {
    if (preset === 'custom') {
      changeDraft({ ...filters, preset });
      setFiltersOpen(true);
      return;
    }
    applyFilters({ ...filters, ...transactionDateRange(preset), preset }, true);
  }

  function removeFilter(key) {
    const next = key === 'date' ? { ...filters, from: '', to: '', preset: 'all' } : { ...filters, [key]: '' };
    applyFilters(next, true);
  }

  function changeTab(value) {
    setTab(value);
  }
  function selectTab(value) { changeTab(value); document.getElementById(`ep-tab-${value}`)?.focus(); }
  return <section className="ep-panel ep-history" aria-labelledby="ep-history-title"><div className="ep-history-heading">
      <div className="ep-label"><ReceiptText size={20} strokeWidth={1.75} aria-hidden="true" /><h2 id="ep-history-title">Transaction history</h2></div>
      {!preview && online && !resource.error && (resource.data || filtersOpen) && <button type="button" className="ep-button" aria-expanded={filtersOpen} aria-controls="ep-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
        <ListFilter size={20} strokeWidth={1.75} aria-hidden="true" /> Filters{activeCount > 0 && ` (${activeCount})`}
      </button>}
    </div>
    <div className="ep-tabs" role="tablist" aria-label="Transaction type" onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); selectTab(event.key === 'Home' ? 'withdrawals' : event.key === 'End' ? 'coins' : tab === 'coins' ? 'withdrawals' : 'coins'); } }}>{[['withdrawals', 'Withdrawals'], ['coins', 'Coupon Coins']].map(([id, label]) => <button key={id} type="button" role="tab" id={`ep-tab-${id}`} aria-selected={tab === id} aria-controls={`ep-panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => changeTab(id)}>{label}</button>)}</div>
    <div role="tabpanel" id={`ep-panel-${tab}`} aria-labelledby={`ep-tab-${tab}`} tabIndex={0} aria-busy={resource.loading}>
      {!preview && <div className="ep-date-presets" role="group" aria-label="Transaction date range">
        {TRANSACTION_DATE_PRESETS.map(([value, label]) => <button key={value} type="button" className="ep-button" aria-pressed={(filters.preset || 'all') === value} onClick={() => choosePreset(value)}>{label}</button>)}
      </div>}
      {activeCount > 0 && <div className="ep-filter-chips" aria-label="Applied transaction filters">
        {(filters.from || filters.to) && filters.preset === 'custom' && <button type="button" className="ep-button" onClick={() => removeFilter('date')} aria-label="Remove date filter">{filters.from || 'Any date'} &ndash; {filters.to || 'Today'} &times;</button>}
        {['type', 'status'].filter(key => filters[key]).map(key => <button key={key} type="button" className="ep-button" onClick={() => removeFilter(key)} aria-label={`Remove ${key} filter`}>{selectOptions([filters[key]])[0].label} &times;</button>)}
        {activeCount > 1 && <button type="button" className="ep-button" onClick={() => applyFilters(EMPTY_FILTERS, true)}>Clear all</button>}
      </div>}
      <form id="ep-filters" hidden={!filtersOpen || preview || !online || Boolean(resource.error)} className="ep-filters"
        onSubmit={event => { event.preventDefault(); applyFilters(draft); }}>
        {draft.preset === 'custom' && <DateRangeFields
          id="ep-transaction-range" from={draft.from} to={draft.to} invalid={invalidRange} error={rangeError} max={localDateValue()}
          onChange={range => changeDraft({ ...draft, ...range })}
        />}
        <div className="ep-filter-field">
          <label htmlFor="ep-filter-type">Transaction Type</label>
          <SelectField id="ep-filter-type" value={draft.type} placeholder="All types"
            options={selectOptions(tab === 'coins' ? COIN_TYPES : WITHDRAWAL_TYPES)}
            onChange={event => changeDraft({ ...draft, type: event.target.value })} />
        </div>
        {tab === 'withdrawals' && <div className="ep-filter-field">
          <label htmlFor="ep-filter-status">Status</label>
          <SelectField id="ep-filter-status" value={draft.status} placeholder="All statuses"
            options={selectOptions(WITHDRAWAL_STATUSES)}
            onChange={event => changeDraft({ ...draft, status: event.target.value })} />
        </div>}
        <div className="ep-filter-actions">
          <button className="ep-button ep-primary" type="submit" disabled={invalidRange}>Apply Filters</button>
          <button className="ep-button" type="button" onClick={() => applyFilters(EMPTY_FILTERS, true)}>Reset Filters</button>
        </div>
      </form>
      {preview ? <p className="ep-empty">Sign in to view your transaction history.</p> : !online ? <p className="ep-empty">Reconnect to view current transaction history.</p> : resource.error ? <ResourceError message={resource.error} onRetry={() => load(tab === 'coins' ? 'wallet' : 'withdrawals', true)} /> : resource.loading && !resource.data ?
        <table className={tab === 'coins' ? 'ep-table ep-table-coins' : 'ep-table'} aria-busy="true">
          <thead><tr>{(tab === 'coins' ? ['Date', 'Transaction', 'Coins', 'Balance after'] : ['Request date', 'Method / reference', 'Amount', 'Status']).map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody><tr className="ep-history-loading-row"><td colSpan={4}><TransactionHistoryLoading coupon={tab === 'coins'} /></td></tr></tbody>
        </table> : !items.length ? <div className="ep-empty"><MotionArtwork kind="noTransactions" size={64} /><strong>{tab === 'coins' ? 'No coin transactions yet' : 'No withdrawals yet'}</strong><p>{tab === 'coins' ? 'Your Coupon Coin activity will appear here.' : 'Your withdrawal requests and their status will appear here.'}</p></div> : !matching.length ? <div className="ep-empty" role="status"><strong>No matching transactions</strong><p>Try changing or clearing your filters.</p><button type="button" className="ep-button" onClick={() => applyFilters(EMPTY_FILTERS, true)}>Clear filters</button></div> : <>
        <table className={tab === 'coins' ? 'ep-table ep-table-coins' : 'ep-table'} role="table"><caption className="ep-sr">{tab === 'coins' ? 'Coupon Coin transactions' : 'Withdrawal requests'}</caption><thead role="rowgroup"><tr role="row">{(tab === 'coins' ? ['Date', 'Transaction', 'Coins', 'Balance after'] : ['Request date', 'Method / reference', 'Amount', 'Status']).map(label => <th role="columnheader" scope="col" key={label}>{label}</th>)}</tr></thead><tbody role="rowgroup">{rows.map(item => <tr role="row" key={item.id}>
          <td role="cell" data-label="Date"><time dateTime={item.created_at}>{formatDate(item.created_at)}</time></td>
          {tab === 'coins' ? <><td role="cell" data-label="Transaction"><strong>{item.type === 'CREDIT' ? 'Credit' : item.type === 'DEBIT' ? 'Deduction' : item.type || 'Transaction'}</strong><span>{item.description}</span>{item.status && <Status status={item.status} />}</td><td role="cell" data-label="Coins" className={item.type === 'CREDIT' ? 'ep-transaction-credit' : undefined}>{isCoinCount(item.amount) && (item.type === 'CREDIT' ? '+' : item.type === 'DEBIT' ? '−' : '')}{coinCount(item.amount)}</td><td role="cell" data-label="Balance after">{coinCount(item.balance_after)}</td></> : <><td role="cell" data-label="Method / reference"><strong>{item.payment_method === 'BANK' ? 'Bank Account' : item.payment_method || 'Not provided'}</strong>{item.payout_reference && <span>{item.payout_reference}</span>}{item.masked_destination && <span>{item.masked_destination}</span>}</td><td role="cell" data-label="Amount"><strong>{formatMoney(item.amount)}</strong></td><td role="cell" data-label="Status"><Status status={item.status} />{item.failure_reason && <span>{item.failure_reason}</span>}</td></>}
        </tr>)}</tbody></table>
        <ProductPagination currentPage={page} totalPages={totalPages} totalItems={matching.length} pageSize={10} itemLabel="transactions" ariaLabel={`${tab === 'coins' ? 'Coupon Coin' : 'Withdrawal'} history pages`} onPageChange={next => setPages(previous => ({ ...previous, [tab]: next }))} />
      </>}
    </div>
  </section>;
}
