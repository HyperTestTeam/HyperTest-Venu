// Keep the utility fixed to the bottom-right corner; only shift upward to clear collisions.
export function findFloatingPosition(width, height, buttonWidth, buttonHeight, bottom, obstacles = [], edge = 24) {
  const gap = 12;
  const left = width - edge - buttonWidth;
  const visible = obstacles.filter(rect => (
    rect.bottom > 0
    && rect.top < height
    && rect.width !== 0
    && rect.height !== 0
    && left < rect.right + gap
    && left + buttonWidth > rect.left - gap
  ));
  const bottoms = [...new Set([bottom, ...visible.map(rect => height - rect.top + gap)])].sort((a, b) => a - b);
  for (const candidate of bottoms) {
    const top = height - candidate - buttonHeight;
    if (top < 12 || candidate < bottom) continue;
    if (!visible.some(rect => top < rect.bottom + gap && top + buttonHeight > rect.top - gap)) {
      return { bottom: candidate, right: edge };
    }
  }
  // A full-screen dialog is above this utility in the native top layer.
  return { bottom, right: edge };
}

export function documentScrollProgress(top, scrollHeight, viewportHeight) {
  const distance = scrollHeight - viewportHeight;
  return distance > 0 ? Math.min(1, Math.max(0, top / distance)) : 0;
}
