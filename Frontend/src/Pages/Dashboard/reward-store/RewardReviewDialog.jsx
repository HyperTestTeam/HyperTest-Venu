import { CheckCircle2, Plus, ShoppingBasket, Sparkles, Trash2 } from 'lucide-react';
import AffiliateDialog from '../components/AffiliateDialog';
import { money } from '../mocks/productCatalogMockData';
import { ALLOWANCE } from './rewardStoreModel';
import './RewardReviewDialog.css';

export default function RewardReviewDialog({
  selected,
  total,
  claimedTotal = 0,
  availableAllowance = ALLOWANCE,
  remaining,
  lastConfirmed = null,
  suggestion = '',
  recommendation = null,
  onToggle,
  onAddCombo,
  onClose,
  onConfirm,
}) {
  const allowanceMessage = !selected.length
    ? `Your basket is empty. ${money(availableAllowance / 100)} available to choose.`
    : remaining === 0
      ? 'Full available allowance selected.'
      : remaining <= 100
        ? "You've used almost your entire available allowance."
        : suggestion || `${money(remaining / 100)} left to choose.`;

  const claimedPct = (claimedTotal / ALLOWANCE) * 100;
  const basketPct = (total / ALLOWANCE) * 100;

  return (
    <AffiliateDialog
      title={lastConfirmed ? 'Rewards selection completed' : 'Review your rewards'}
      hideTitle
      onClose={onClose}
      className="reward-drawer reward-review-modal"
    >
      {titleId => (
        <div className="reward-review-shell">
          <header className="reward-review-header">
            <div className="reward-review-title-row">
              <span className="reward-review-icon" aria-hidden="true">
                {lastConfirmed ? <CheckCircle2 size={20} /> : <ShoppingBasket size={20} />}
              </span>
              <div className="reward-review-heading">
                <h2 id={titleId}>{lastConfirmed ? 'Rewards selection completed' : 'Review your rewards'}</h2>
                <div className="reward-review-badges">
                  <span>
                    {lastConfirmed
                      ? `${lastConfirmed.count} ${lastConfirmed.count === 1 ? 'item' : 'items'} claimed`
                      : `${selected.length} ${selected.length === 1 ? 'item' : 'items'}`}
                  </span>
                  <span className="reward-demo">DEMO</span>
                </div>
              </div>
            </div>
          </header>

          {lastConfirmed ? (
            <>
              <div className="reward-review-body reward-review-success-body">
                <div className="reward-review-success-card" role="status" aria-live="polite">
                  <div className="reward-review-success-mark" aria-hidden="true">
                    <CheckCircle2 size={36} />
                  </div>
                  <h3>Rewards selection completed</h3>
                  <p>
                    {lastConfirmed.count} {lastConfirmed.count === 1 ? 'product' : 'products'} ·{' '}
                    <strong>{money(lastConfirmed.totalPaise / 100)}</strong> confirmed in this demo flow.
                  </p>
                  <p className="reward-review-remaining-note">
                    {lastConfirmed.remainingPaise > 0
                      ? `${money(lastConfirmed.remainingPaise / 100)} allowance remains available for future claims.`
                      : 'Full ₹599 reward allowance redeemed.'}
                  </p>
                  <p className="reward-review-demo-note">
                    Demo only: no real order, delivery, or payment is created.
                  </p>
                </div>
              </div>

              <footer className="reward-review-footer">
                {lastConfirmed.remainingPaise > 0 && (
                  <button type="button" className="reward-review-secondary" onClick={onClose}>
                    Continue choosing
                  </button>
                )}
                <button type="button" className="af-primary reward-review-confirm" onClick={onClose}>
                  Done
                </button>
              </footer>
            </>
          ) : (
            <>
              <div className="reward-review-body">
                <section className="reward-review-allowance" aria-label="Reward allowance progress">
                  <div className="reward-review-allowance-top" role="status" aria-live="polite" aria-atomic="true">
                    <span>
                      {claimedTotal > 0 ? <><strong>{money(claimedTotal / 100)}</strong> claimed · </> : null}
                      <strong>{money(total / 100)}</strong> selected
                    </span>
                    <span><strong>{money(remaining / 100)}</strong> remaining</span>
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
                  <p className="reward-review-context" role="status" aria-live="polite">
                    {allowanceMessage}
                  </p>
                </section>

                <section className="reward-review-items" aria-label="Selected reward products">
                  {selected.length ? selected.map(product => (
                    <div className="reward-review-item" key={product.id}>
                      <div
                        className="reward-review-thumb"
                        style={{ backgroundColor: product.color || '#eef4ef' }}
                      >
                        <img
                          src={`/affiliate/products/${product.assetId}.svg`}
                          width="64"
                          height="64"
                          alt={product.name}
                        />
                      </div>
                      <div className="reward-review-meta">
                        <small>{product.category}</small>
                        <strong>{product.name}</strong>
                        <span className="reward-review-qty">Qty: 1</span>
                      </div>
                      <div className="reward-review-end">
                        <strong>{money(product.pricePaise / 100)}</strong>
                        <button
                          type="button"
                          className="reward-review-remove"
                          aria-label={`Remove ${product.name}`}
                          onClick={() => onToggle(product.id)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  )) : (
                    <p className="reward-review-empty" role="status">
                      Your basket is empty. Continue choosing to add a reward.
                    </p>
                  )}
                </section>

                {recommendation && (
                  <section className="reward-review-suggestion" aria-label="Recommended reward for remaining allowance">
                    <div className="reward-review-suggestion-head">
                      <Sparkles size={14} aria-hidden="true" />
                      <span>
                        {recommendation.isExactMatch
                          ? `Exact match for remaining ${money(remaining / 100)}`
                          : `Fits your ${money(remaining / 100)} remaining`}
                      </span>
                    </div>

                    {recommendation.type === 'combo' ? (
                      <div className="reward-review-combo">
                        <div className="reward-review-combo-list">
                          {recommendation.items.map(item => (
                            <div className="reward-review-suggestion-row" key={item.id}>
                              <div
                                className="reward-review-thumb reward-review-thumb-sm"
                                style={{ backgroundColor: item.color || '#eef4ef' }}
                              >
                                <img
                                  src={`/affiliate/products/${item.assetId}.svg`}
                                  width="48"
                                  height="48"
                                  alt={item.name}
                                />
                              </div>
                              <div className="reward-review-meta">
                                <small>{item.category}</small>
                                <strong>{item.name}</strong>
                                <span className="reward-review-qty">{money(item.pricePaise / 100)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="reward-review-add-btn"
                          aria-label={`Add both ${recommendation.items.map(i => i.name).join(' and ')}`}
                          onClick={() => onAddCombo(recommendation.items.map(i => i.id))}
                        >
                          <Plus size={15} aria-hidden="true" />
                          <span>Add both ({money(recommendation.totalPaise / 100)})</span>
                        </button>
                      </div>
                    ) : (
                      <div className="reward-review-suggestion-row">
                        <div
                          className="reward-review-thumb reward-review-thumb-sm"
                          style={{ backgroundColor: recommendation.items[0].color || '#eef4ef' }}
                        >
                          <img
                            src={`/affiliate/products/${recommendation.items[0].assetId}.svg`}
                            width="52"
                            height="52"
                            alt={recommendation.items[0].name}
                          />
                        </div>
                        <div className="reward-review-meta">
                          <small>{recommendation.items[0].category}</small>
                          <strong>{recommendation.items[0].name}</strong>
                          <span className="reward-review-qty">{money(recommendation.items[0].pricePaise / 100)}</span>
                        </div>
                        <button
                          type="button"
                          className="reward-review-add-btn"
                          aria-label={`Add ${recommendation.items[0].name}`}
                          onClick={() => onToggle(recommendation.items[0].id)}
                        >
                          <Plus size={15} aria-hidden="true" />
                          <span>Add</span>
                        </button>
                      </div>
                    )}
                  </section>
                )}

                <section className="reward-review-summary" aria-label="Reward summary">
                  <dl>
                    <div>
                      <dt>Reward allowance</dt>
                      <dd>₹599</dd>
                    </div>
                    {claimedTotal > 0 && (
                      <div>
                        <dt>Previously claimed</dt>
                        <dd>{money(claimedTotal / 100)}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Current claim value</dt>
                      <dd>{money(total / 100)}</dd>
                    </div>
                    <div>
                      <dt>Remaining after confirmation</dt>
                      <dd>{money(remaining / 100)}</dd>
                    </div>
                    <div className="reward-review-total">
                      <dt>Amount payable</dt>
                      <dd>₹0 in this mock flow</dd>
                    </div>
                  </dl>
                  <p className="reward-review-disclaimer">
                    Unused allowance remains available for future claims and is not paid out. Demo only — no real payment, order or delivery is created.
                  </p>
                </section>
              </div>

              <footer className="reward-review-footer">
                <button type="button" className="reward-review-secondary" onClick={onClose}>
                  Continue choosing
                </button>
                <button
                  type="button"
                  className="af-primary reward-review-confirm"
                  disabled={!selected.length || total <= 0}
                  onClick={onConfirm}
                >
                  Confirm demo selection
                </button>
              </footer>
            </>
          )}
        </div>
      )}
    </AffiliateDialog>
  );
}
