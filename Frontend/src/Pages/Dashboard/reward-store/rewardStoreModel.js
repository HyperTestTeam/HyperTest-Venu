import { products } from '../mocks/productCatalogMockData.js';

export const ALLOWANCE = 59900;
// Independent demo valuations; never use catalog retail prices or wallet balances.
const prices = [299, 299, 300, 199, 99, 399];
export const rewards = prices.map((price, index) => ({
  ...products[index],
  id: `reward-${index + 1}`,
  assetId: products[index].assetId || products[index].legacyId || products[index].id,
  pricePaise: price * 100,
}));

const rewardById = new Map(rewards.map(product => [product.id, product]));

export const totalOf = ids =>
  rewards
    .filter(product => ids.includes(product.id))
    .reduce((sum, product) => sum + product.pricePaise, 0);

function uniqueValidIds(list, exclude = [], budgetPaise = ALLOWANCE) {
  const result = [];
  let runningTotal = 0;
  for (const id of Array.isArray(list) ? list : []) {
    const product = rewardById.get(id);
    if (!product || exclude.includes(id) || result.includes(id)) continue;
    if (runningTotal + product.pricePaise > budgetPaise) continue;
    result.push(id);
    runningTotal += product.pricePaise;
  }
  return result;
}

export function normalizeSelection(value) {
  const empty = { ids: [], claimedIds: [], claims: [] };
  if (!value || typeof value !== 'object') return empty;

  // Migrate legacy { ids, claimed: true } format into partial/cumulative claim history.
  if (value.claimed === true && !Array.isArray(value.claimedIds)) {
    const legacyIds = uniqueValidIds(value.ids, [], ALLOWANCE);
    if (!legacyIds.length) return empty;
    return {
      ids: [],
      claimedIds: legacyIds,
      claims: [{
        id: 'claim-legacy',
        ids: legacyIds,
        totalPaise: totalOf(legacyIds),
        claimedAt: '',
      }],
    };
  }

  const claimedIds = uniqueValidIds(value.claimedIds, [], ALLOWANCE);
  const claimedTotal = totalOf(claimedIds);
  const ids = uniqueValidIds(value.ids, claimedIds, ALLOWANCE - claimedTotal);

  const claims = Array.isArray(value.claims)
    ? value.claims
        .filter(c => c && typeof c === 'object' && Array.isArray(c.ids))
        .map((c, idx) => {
          const validIds = c.ids.filter(id => claimedIds.includes(id));
          return validIds.length
            ? {
                id: typeof c.id === 'string' && c.id ? c.id : `claim-${idx + 1}`,
                ids: validIds,
                totalPaise: totalOf(validIds),
                claimedAt: typeof c.claimedAt === 'string' ? c.claimedAt : '',
              }
            : null;
        })
        .filter(Boolean)
    : [];

  if (claimedIds.length && !claims.length) {
    claims.push({
      id: 'claim-1',
      ids: claimedIds,
      totalPaise: claimedTotal,
      claimedAt: '',
    });
  }

  return { ids, claimedIds, claims };
}

export function toggleReward(state, id) {
  if (!rewardById.has(id) || state.claimedIds.includes(id)) return state;
  if (state.ids.includes(id)) {
    return { ...state, ids: state.ids.filter(item => item !== id) };
  }
  const claimedTotal = totalOf(state.claimedIds);
  const nextIds = [...state.ids, id];
  return claimedTotal + totalOf(nextIds) <= ALLOWANCE
    ? { ...state, ids: nextIds }
    : state;
}

export function addRewards(state, idsToAdd) {
  const candidates = uniqueValidIds(
    idsToAdd,
    [...state.claimedIds, ...state.ids],
    ALLOWANCE - totalOf(state.claimedIds) - totalOf(state.ids),
  );
  if (!candidates.length || candidates.length !== (Array.isArray(idsToAdd) ? idsToAdd.length : 0)) {
    return state;
  }
  const nextIds = [...state.ids, ...candidates];
  return totalOf(state.claimedIds) + totalOf(nextIds) <= ALLOWANCE
    ? { ...state, ids: nextIds }
    : state;
}

export function confirmClaim(state) {
  if (!state.ids.length) return state;
  const claimedTotal = totalOf(state.claimedIds);
  const basketTotal = totalOf(state.ids);
  if (basketTotal <= 0 || claimedTotal + basketTotal > ALLOWANCE) return state;

  const nextClaimedIds = [...state.claimedIds, ...state.ids];
  const nextClaim = {
    id: `claim-${Date.now()}-${state.claims.length + 1}`,
    ids: [...state.ids],
    totalPaise: basketTotal,
    claimedAt: new Date().toISOString(),
  };

  return {
    ids: [],
    claimedIds: nextClaimedIds,
    claims: [...state.claims, nextClaim],
  };
}

export const storageKey = accountId =>
  `zaylope:mock:member-rewards:v1:${encodeURIComponent(accountId)}`;

export function readSelection(storage, accountId) {
  try {
    return normalizeSelection(JSON.parse(storage.getItem(storageKey(accountId))));
  } catch {
    return { ids: [], claimedIds: [], claims: [] };
  }
}

export function saveSelection(storage, accountId, state) {
  try {
    storage.setItem(storageKey(accountId), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
