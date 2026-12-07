import { useEffect, useRef, useState } from 'react';
import { money } from '../mocks/productCatalogMockData';
import {
  ALLOWANCE,
  addRewards,
  confirmClaim,
  readSelection,
  rewards,
  saveSelection,
  toggleReward,
  totalOf,
} from './rewardStoreModel';

function findExactCombo(pool, targetPaise) {
  for (let i = 0; i < pool.length; i += 1) {
    for (let j = i + 1; j < pool.length; j += 1) {
      if (pool[i].pricePaise + pool[j].pricePaise === targetPaise) {
        return [pool[i], pool[j]];
      }
    }
  }
  return null;
}

export function useMemberRewards(accountId) {
  const [selection, setSelection] = useState(() => readSelection(window.localStorage, accountId));
  const [reviewOpen, setReviewOpen] = useState(false);
  const [lastConfirmed, setLastConfirmed] = useState(null);
  const [saved, setSaved] = useState(true);
  const confirmingRef = useRef(false);

  useEffect(() => {
    if (!reviewOpen) return;
    const trapTab = event => {
      if (event.key !== 'Tab') return;
      const dialog = document.querySelector('dialog.reward-drawer');
      const controls = [...(dialog?.querySelectorAll('button:not(:disabled), a[href], [tabindex="0"]') || [])];
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', trapTab, true);
    return () => document.removeEventListener('keydown', trapTab, true);
  }, [reviewOpen]);

  const claimedTotal = totalOf(selection.claimedIds);
  const availableAllowance = Math.max(0, ALLOWANCE - claimedTotal);
  const isFullyRedeemed = availableAllowance <= 0;

  const total = totalOf(selection.ids);
  const remaining = Math.max(0, availableAllowance - total);

  const eligibleRewards = rewards.filter(product => !selection.claimedIds.includes(product.id));
  const selected = eligibleRewards.filter(product => selection.ids.includes(product.id));
  const fits = eligibleRewards.filter(product => !selection.ids.includes(product.id) && product.pricePaise <= remaining);
  const exactMatches = remaining > 0 ? fits.filter(product => product.pricePaise === remaining) : [];
  const exactCombo = remaining > 0 && !exactMatches.length ? findExactCombo(fits, remaining) : null;

  const recommendation = remaining > 0
    ? exactMatches[0]
      ? { type: 'single', items: [exactMatches[0]], isExactMatch: true, totalPaise: exactMatches[0].pricePaise }
      : exactCombo
        ? { type: 'combo', items: exactCombo, isExactMatch: true, totalPaise: remaining }
        : fits.length
          ? (() => {
              const best = [...fits].sort((a, b) => b.pricePaise - a.pricePaise)[0];
              return { type: 'single', items: [best], isExactMatch: false, totalPaise: best.pricePaise };
            })()
          : null
    : null;

  const categories = ['All', ...new Set(eligibleRewards.map(product => product.category)), 'Fits Balance'];

  const message = isFullyRedeemed
    ? 'Full ₹599 reward allowance redeemed.'
    : !total
      ? claimedTotal > 0
        ? `${money(availableAllowance / 100)} reward allowance still available.`
        : 'Choose a little something for yourself.'
      : remaining === 0
        ? 'Full available allowance selected. Ready to review your basket.'
        : exactMatches.length === 1
          ? `${money(remaining / 100)} left — ${exactMatches[0].name} is an exact match.`
          : exactCombo
            ? `${money(remaining / 100)} left — ${exactCombo[0].name} + ${exactCombo[1].name} match your remaining balance.`
            : fits.length > 0
              ? `${money(remaining / 100)} left — ${fits.length} more ${fits.length === 1 ? 'pick fits' : 'picks fit'} your balance.`
              : `${money(total / 100)} selected — no additional items fit the ${money(remaining / 100)} remaining. Unused allowance stays available.`;

  function toggle(id) {
    setSelection(prev => {
      const next = toggleReward(prev, id);
      if (next === prev) return prev;
      setSaved(saveSelection(window.localStorage, accountId, next));
      return next;
    });
  }

  function addCombo(idsToAdd) {
    setSelection(prev => {
      const next = addRewards(prev, idsToAdd);
      if (next === prev) return prev;
      setSaved(saveSelection(window.localStorage, accountId, next));
      return next;
    });
  }

  function confirm() {
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    setSelection(prev => {
      const next = confirmClaim(prev);
      if (next === prev) {
        confirmingRef.current = false;
        return prev;
      }
      setSaved(saveSelection(window.localStorage, accountId, next));
      const latestClaim = next.claims.at(-1);
      setLastConfirmed({
        count: latestClaim.ids.length,
        totalPaise: latestClaim.totalPaise,
        remainingPaise: Math.max(0, ALLOWANCE - totalOf(next.claimedIds)),
      });
      return next;
    });
  }

  function openReview() {
    setLastConfirmed(null);
    confirmingRef.current = false;
    setReviewOpen(true);
  }

  function closeReview() {
    setReviewOpen(false);
    setLastConfirmed(null);
    confirmingRef.current = false;
  }

  return {
    selection,
    eligibleRewards,
    claimedTotal,
    availableAllowance,
    isFullyRedeemed,
    total,
    remaining,
    selected,
    fits,
    exactMatches,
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
  };
}
