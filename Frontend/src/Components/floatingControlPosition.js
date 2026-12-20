// Prefer the established bottom-right position, then move above colliding controls.
export function findFloatingPosition(width, height, buttonWidth, buttonHeight, bottom, obstacles = []) {
  const gap = 12;
  const visible = obstacles.filter(rect => rect.bottom > 0 && rect.top < height && rect.width !== 0 && rect.height !== 0);
  const bottoms = [...new Set([bottom, ...visible.map(rect => height - rect.top + gap)])].sort((a, b) => a - b);
  const rights = [24, Math.max(24, width - buttonWidth - 24)];
  for (const right of rights) {
    for (const candidate of bottoms) {
      const left = width - right - buttonWidth;
      const top = height - candidate - buttonHeight;
      if (top < 12 || candidate < bottom) continue;
      if (!visible.some(rect => left < rect.right + gap && left + buttonWidth > rect.left - gap && top < rect.bottom + gap && top + buttonHeight > rect.top - gap)) {
        return { bottom: candidate, right };
      }
    }
  }
  // A full-screen dialog is above this utility in the native top layer.
  return { bottom, right: 24 };
}
