import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Gift, ShoppingBasket } from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import { money } from '../mocks/productCatalogMockData';
import { ALLOWANCE } from './rewardStoreModel';
import { useMemberRewards } from './useMemberRewards';
import RewardProductCard from './RewardProductCard';
import RewardReviewDialog from './RewardReviewDialog';
import './member-reward-store.css';
import './home-member-rewards.css';

export default function MemberRewardStore({ accountId }) {
  const {
    selection,
    eligibleRewards,
    claimedTotal,
    availableAllowance,
    isFullyRedeemed,
    total,
    remaining,
    selected,
    fits,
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

  const [filter, setFilter] = useState('All');
  const [edges, setEdges] = useState({ start: true, end: false });
  const trackRef = useRef(null);
  const titleId = useId();

  const visible = filter === 'Fits Balance'
    ? eligibleRewards.filter(product => selection.ids.includes(product.id) || product.pricePaise <= remaining)
    : eligibleRewards.filter(product => filter === 'All' || product.category === filter);
  const visibleKey = visible.map(product => product.id).join(',');

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const updateEdges = () => {
      setEdges({
        start: track.scrollLeft < 2,
        end: track.scrollLeft + track.clientWidth >= track.scrollWidth - 2,
      });
      const bounds = track.getBoundingClientRect();
      for (const card of track.querySelectorAll('.reward-card')) {
        const rect = card.getBoundingClientRect();
        card.classList.toggle('reward-peek', rect.left < bounds.left - 2 || rect.right > bounds.right + 2);
      }
    };
    const observer = new ResizeObserver(updateEdges);
    observer.observe(track);
    track.addEventListener('scroll', updateEdges, { passive: true });
    updateEdges();
    return () => {
      observer.disconnect();
      track.removeEventListener('scroll', updateEdges);
    };
  }, [visibleKey, isFullyRedeemed]);

  function move(direction) {
    const track = trackRef.current;
    if (!track?.firstElementChild) return;
    const gap = parseFloat(getComputedStyle(track).columnGap || '12') || 12;
    const step = track.firstElementChild.getBoundingClientRect().width + gap;
    track.scrollBy({
      left: direction * step,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  function chooseFilter(category) {
    setFilter(category);
    trackRef.current?.scrollTo({ left: 0, behavior: 'instant' });
  }

  if (isFullyRedeemed && !reviewOpen) {
    return null;
  }

  const claimedPct = (claimedTotal / ALLOWANCE) * 100;
  const basketPct = (total / ALLOWANCE) * 100;

  return (
    <>
      {!isFullyRedeemed && (
        <section className="reward-store reward-home" aria-labelledby={titleId}>
          <div className="reward-banner">
            <div className="reward-intro">
              <span className="reward-eyebrow">
                <Gift size={15} aria-hidden="true" /> Exclusive Member Rewards <span className="reward-demo">DEMO</span>
              </span>
              <h2 id={titleId}>Your rewards. Your choice.</h2>
              <p>Mix and match your favourites. Mock benefit only.</p>
            </div>
            <div className="reward-budget">
              <div className="reward-allowance">
                <strong>{money(remaining / 100)}</strong>
                <span>
                  available balance

                </span>
              </div>
              <div className="reward-values" role="status" aria-live="polite" aria-atomic="true">
                <span>Selected: <b>{money(total / 100)}</b></span>
                <span>Allowance: <b>{money(ALLOWANCE / 100)}</b></span>
                {claimedTotal > 0 && <span>Claimed: <b>{money(claimedTotal / 100)}</b></span>}
              </div>
              <div
                className="reward-progress"
                role="progressbar"
                aria-label="Reward allowance selected"
                aria-valuemin={0}
                aria-valuemax={ALLOWANCE / 100}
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

          <div className="reward-toolbar">
            <h3 className="af-sr">Find your favourites</h3>
            <div className="reward-filters" role="group" aria-label="Filter member rewards">
              {categories.map(category => (
                <button
                  type="button"
                  key={category}
                  aria-pressed={filter === category}
                  onClick={() => chooseFilter(category)}
                >
                  {category}
                </button>
              ))}
            </div>
            <div className="reward-discovery-actions">
              <Link to={affiliatePath('member-rewards')} className="reward-view-all">
                <span>View all rewards</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <div className="reward-nav">
                <button
                  type="button"
                  aria-label="Previous member rewards"
                  disabled={edges.start}
                  onClick={() => move(-1)}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next member rewards"
                  disabled={edges.end}
                  onClick={() => move(1)}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div
            className="reward-track"
            ref={trackRef}
            role="region"
            aria-label="Member reward products"
            tabIndex={0}
            onKeyDown={event => {
              if (event.target === event.currentTarget && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
                event.preventDefault();
                move(event.key === 'ArrowRight' ? 1 : -1);
              }
            }}
          >
            {visible.map(product => {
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
                  describeId={`${titleId}-${product.id}-rail`}
                  className=""
                  onToggle={toggle}
                />
              );
            })}
            {!visible.length && (
              <p className="reward-empty">
                No picks fit this balance. Review your basket or remove an item to explore more.
              </p>
            )}
          </div>

          <div className="reward-context" key={`${claimedTotal}-${remaining}`} role="status">
            <span>{message}</span>
            {total > 0 && fits.length > 0 && (
              <Link to={`${affiliatePath('member-rewards')}?filter=fits`} className="reward-see-fits">
                See matching picks →
              </Link>
            )}
          </div>

          {selected.length > 0 && (
            <div className="reward-basket">
              <ShoppingBasket size={23} aria-hidden="true" />
              <span>
                <strong>
                  {selected.length} {selected.length === 1 ? 'item' : 'items'} <span aria-hidden="true">·</span> {money(total / 100)}
                </strong>
                <small>
                  {money(remaining / 100)} remaining after selection · Demo only
                </small>
              </span>
              <button type="button" onClick={openReview}>
                Review Selection <span aria-hidden="true">→</span>
              </button>
            </div>
          )}

          <p className="reward-home-disclosure">Separate from membership payment and affiliate earnings.</p>

          {!saved && (
            <p role="status">Selections cannot be saved on this device. Keep this page open to finish.</p>
          )}
        </section>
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
    </>
  );
}
