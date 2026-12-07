import { useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Gift, Search, ShoppingBasket, X } from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import { money } from '../mocks/productCatalogMockData';
import { ALLOWANCE } from './rewardStoreModel';
import { useMemberRewards } from './useMemberRewards';
import RewardProductCard from './RewardProductCard';
import RewardReviewDialog from './RewardReviewDialog';
import './member-reward-store.css';
import './member-rewards-page.css';

export default function MemberRewardsPage({ accountId }) {
  const [params, setParams] = useSearchParams();
  const initialFilter = params.get('filter') === 'fits' ? 'Fits Balance' : 'All';
  const [filter, setFilter] = useState(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const titleId = useId();
  const bannerTitleId = useId();

  const {
    selection,
    eligibleRewards,
    claimedTotal,
    availableAllowance,
    isFullyRedeemed,
    total,
    remaining,
    selected,
    recommendation,
    categories,
    message,
    saved,
    lastConfirmed,
    reviewOpen,
    openReview,
    closeReview,
    toggle,
    addCombo,
    confirm,
  } = useMemberRewards(accountId);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = eligibleRewards.filter(product => {
    const matchesCategory = filter === 'Fits Balance'
      ? selection.ids.includes(product.id) || product.pricePaise <= remaining
      : filter === 'All' || product.category === filter;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return product.name.toLowerCase().includes(normalizedQuery)
      || product.category.toLowerCase().includes(normalizedQuery);
  });

  const hasActiveFilters = filter !== 'All' || normalizedQuery.length > 0;
  const claimedPct = (claimedTotal / ALLOWANCE) * 100;
  const basketPct = (total / ALLOWANCE) * 100;

  function selectFilter(nextFilter) {
    setFilter(nextFilter);
    if (params.has('filter')) {
      const next = new URLSearchParams(params);
      next.delete('filter');
      setParams(next, { replace: true });
    }
  }

  function clearFilters() {
    setSearchQuery('');
    selectFilter('All');
  }

  return (
    <section className={`reward-page${selected.length && !isFullyRedeemed ? ' has-basket' : ''}`} aria-labelledby={titleId}>
      <header className="reward-page-head">
        <Link to={affiliatePath('dashboard')} className="reward-page-back" aria-label="Back to dashboard home">
          <ArrowLeft size={19} aria-hidden="true" />
        </Link>
        <h1 id={titleId}>Member Rewards</h1>
      </header>

      {isFullyRedeemed ? (
        <section className="reward-claimed" aria-labelledby={bannerTitleId}>
          <Gift aria-hidden="true" />
          <div>
            <h2 id={bannerTitleId}>Full ₹599 reward allowance redeemed</h2>
            <p>
              {selection.claimedIds.length} {selection.claimedIds.length === 1 ? 'item' : 'items'} ·{' '}
              {money(claimedTotal / 100)} claimed across {selection.claims.length}{' '}
              {selection.claims.length === 1 ? 'selection' : 'selections'}. Demo only; no order or delivery is created.
            </p>
            <Link to={affiliatePath('dashboard')} className="reward-claimed-back">
              Back to Dashboard Home
            </Link>
          </div>
        </section>
      ) : (
        <>
          <div className="reward-banner reward-page-banner">
            <div className="reward-intro">
              <span className="reward-eyebrow">
                <Gift size={15} aria-hidden="true" /> Exclusive Member Rewards <span className="reward-demo">DEMO</span>
              </span>
              <h2 id={bannerTitleId}>Your rewards. Your choice.</h2>
              <p>Mix and match your favourite products.</p>
            </div>
            <div className="reward-budget">
              <div className="reward-allowance">
                <strong>₹599</strong>
                <span>reward allowance<small>Separate mock benefit</small></span>
              </div>
              <div className="reward-values" role="status" aria-live="polite" aria-atomic="true">
                {claimedTotal > 0 && <span><b>{money(claimedTotal / 100)}</b> claimed</span>}
                <span><b>{money(availableAllowance / 100)}</b> available</span>
                {total > 0 && <span><b>{money(total / 100)}</b> in basket</span>}
              </div>
              <div
                className="reward-progress"
                role="progressbar"
                aria-label="Reward allowance used"
                aria-valuemin={0}
                aria-valuemax={599}
                aria-valuenow={(claimedTotal + total) / 100}
              >
                {claimedTotal > 0 && (
                  <span className="reward-progress-claimed" style={{ width: `${claimedPct}%` }} />
                )}
                {total > 0 && (
                  <span className="reward-progress-basket" style={{ width: `${basketPct}%` }} />
                )}
              </div>
            </div>
          </div>

          <div className="reward-page-controls">
            <div className="reward-page-search-row">
              <label className="reward-page-search">
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search rewards by product name"
                  placeholder="Search rewards..."
                  value={searchQuery}
                  onChange={event => setSearchQuery(event.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="reward-search-clear"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
              </label>
              <div className="reward-page-count" role="status" aria-live="polite">
                <span>
                  {filtered.length} {filtered.length === 1 ? 'product' : 'products'}
                </span>
                {hasActiveFilters && (
                  <button type="button" className="reward-clear-filters" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            <div className="reward-filters reward-page-filters" role="group" aria-label="Filter member rewards by category">
              {categories.map(category => (
                <button
                  type="button"
                  key={category}
                  aria-pressed={filter === category}
                  onClick={() => selectFilter(category)}
                >
                  {category}
                </button>
              ))}
            </div>

            <p className="reward-page-context" role="status" aria-live="polite">
              {message}
            </p>
          </div>

          {filtered.length ? (
            <div key={filter} className="reward-page-grid" role="region" aria-label="Member reward products">
              {filtered.map(product => {
                const active = selection.ids.includes(product.id);
                const exceeds = !active && product.pricePaise > remaining;
                const exactMatch = remaining > 0 && !active && product.pricePaise === remaining;
                return (
                  <RewardProductCard
                    key={product.id}
                    product={product}
                    active={active}
                    exceeds={exceeds}
                    exactMatch={exactMatch}
                    remaining={remaining}
                    describeId={`${titleId}-${product.id}`}
                    onToggle={toggle}
                  />
                );
              })}
            </div>
          ) : (
            <div className="reward-page-empty" role="status">
              <Search size={30} aria-hidden="true" />
              <h2>No matching rewards</h2>
              <p>
                {filter === 'Fits Balance'
                  ? 'No remaining products fit your current balance. Review your basket or remove an item to explore more.'
                  : 'Try a different search term or category filter.'}
              </p>
              {hasActiveFilters && (
                <button type="button" className="af-primary" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          )}

          {!saved && (
            <p className="reward-save-warning" role="status">
              Selections cannot be saved on this device. Keep this page open to finish.
            </p>
          )}

          {selected.length > 0 && (
            <div className="reward-page-basket" role="region" aria-label="Reward basket summary">
              <ShoppingBasket size={21} aria-hidden="true" />
              <div className="reward-page-basket-info">
                <strong>
                  {selected.length} {selected.length === 1 ? 'item' : 'items'} · {money(total / 100)}
                </strong>
                <small>
                  {remaining === 0
                    ? 'Full available allowance selected · Demo only'
                    : `${money(remaining / 100)} remaining after selection · Demo only`}
                </small>
              </div>
              <button type="button" onClick={openReview}>
                Review Basket <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </>
      )}

      {reviewOpen && (
        <RewardReviewDialog
          selected={selected}
          total={total}
          claimedTotal={claimedTotal}
          availableAllowance={availableAllowance}
          remaining={remaining}
          lastConfirmed={lastConfirmed}
          suggestion={message}
          recommendation={recommendation}
          onToggle={toggle}
          onAddCombo={addCombo}
          onClose={closeReview}
          onConfirm={confirm}
        />
      )}
    </section>
  );
}
