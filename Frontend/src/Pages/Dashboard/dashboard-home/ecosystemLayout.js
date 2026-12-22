export const TOUR_TIMINGS = Object.freeze({ activation: 60, outbound: 250, settle: 0, arrival: 120, reading: 2700, exit: 120, returning: 200, returnRest: 0, between: 50 });
export const TOUR_DURATION_MS = Object.values(TOUR_TIMINGS).reduce((sum, ms) => sum + ms, 0) * 6;
export const LAYOUT_TRANSITION_MS = 220;
export const LAYOUT_TRANSITION_FALLBACK_MS = 280;

const roundCoord = (value) => Math.round(value * 10) / 10;

export function buildEcosystemPath(hub, target) {
  if (!hub || !target) return '';
  const hx = roundCoord(hub.x);
  const hy = roundCoord(hub.y);
  const tx = roundCoord(target.x);
  const ty = roundCoord(target.y);
  return `M${hx} ${hy} Q${tx} ${hy} ${tx} ${ty}`;
}

export function chooseEcosystemCardPlacement({ width, height, card, active, obstacles, gap = 12, visible = { left: 0, top: 0, right: width, bottom: height } }) {
  if (!active || card.width > width || card.height > height) return null;
  const cx = (active.left + active.right) / 2, cy = (active.top + active.bottom) / 2;
  const candidates = [];
  const clampX = x => Math.max(visible.left + gap, Math.min(visible.right - card.width - gap, x));
  const clampY = y => Math.max(visible.top + gap, Math.min(visible.bottom - card.height - gap, y));
  for (const left of [active.right + gap, active.left - card.width - gap]) {
    for (const top of [clampY(cy - card.height / 2), ...obstacles.flatMap(o => [o.top - card.height - gap, o.bottom + gap])]) candidates.push({ left, top, side: left > cx ? 'right' : 'left' });
  }
  for (const top of [active.bottom + gap, active.top - card.height - gap]) {
    for (const left of [clampX(cx - card.width / 2), ...obstacles.flatMap(o => [o.left - card.width - gap, o.right + gap])]) candidates.push({ left, top, side: top > cy ? 'bottom' : 'top' });
  }
  return candidates.filter(p => {
    const right = p.left + card.width, bottom = p.top + card.height;
    return p.left >= Math.max(gap, visible.left + gap) && p.top >= Math.max(gap, visible.top + gap) && right <= Math.min(width - gap, visible.right - gap) && bottom <= Math.min(height - gap, visible.bottom - gap) &&
      !obstacles.some(o => p.left < o.right + gap && right > o.left - gap && p.top < o.bottom + gap && bottom > o.top - gap);
  }).sort((a, b) => Math.hypot(a.left + card.width / 2 - cx, a.top + card.height / 2 - cy) - Math.hypot(b.left + card.width / 2 - cx, b.top + card.height / 2 - cy))[0] || null;
}

export function guidePairVisible(card, feature, visible, obstacles = []) {
  const inside = r => r.left >= visible.left && r.right <= visible.right && r.top >= visible.top && r.bottom <= visible.bottom;
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  return inside(card) && inside(feature) && !obstacles.some(o => overlaps(card, o) || overlaps(feature, o));
}
