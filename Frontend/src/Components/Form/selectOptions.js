export function normalizeSelectOptions(options = []) {
  return options.map((option) => {
    if (typeof option === 'string' || typeof option === 'number') {
      const text = String(option);
      return {
        value: text,
        label: text,
        keywords: '',
        disabled: false,
      };
    }

    const value = option?.value != null ? String(option.value) : String(option?.id ?? option?.code ?? '');
    const label = option?.label != null ? String(option.label) : String(option?.name ?? value);
    const keywords = Array.isArray(option?.keywords)
      ? option.keywords.join(' ')
      : String(option?.keywords ?? option?.code ?? '');

    return {
      value,
      label,
      keywords,
      disabled: Boolean(option?.disabled),
      meta: option?.meta || '',
    };
  });
}

function normalizeQuery(text) {
  return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function filterSelectOptions(normalizedOptions = [], query = '') {
  const q = normalizeQuery(query);
  if (!q) return normalizedOptions;

  const startsWith = [];
  const contains = [];

  for (const opt of normalizedOptions) {
    const labelLower = opt.label.toLowerCase();
    const keywordsLower = opt.keywords ? opt.keywords.toLowerCase() : '';
    const valueLower = opt.value.toLowerCase();

    if (labelLower.startsWith(q) || valueLower.startsWith(q)) {
      startsWith.push(opt);
    } else if (
      labelLower.includes(q)
      || valueLower.includes(q)
      || (keywordsLower && keywordsLower.includes(q))
    ) {
      contains.push(opt);
    }
  }

  return [...startsWith, ...contains];
}

export function computeDropdownPlacement({
  triggerRect,
  viewportWidth,
  viewportHeight,
  headerBottom = 0,
  bottomNavTop = null,
  preferredMaxHeight = 300,
  margin = 8,
  gap = 6,
}) {
  const safeWidth = Math.min(
    Math.max(0, Math.round(triggerRect.width)),
    Math.max(0, viewportWidth - margin * 2),
  );
  const left = Math.max(
    margin,
    Math.min(triggerRect.left, viewportWidth - safeWidth - margin),
  );

  const effectiveBottom = bottomNavTop != null && bottomNavTop > 0
    ? Math.min(viewportHeight, bottomNavTop)
    : viewportHeight;
  const effectiveTop = Math.max(0, headerBottom);

  const spaceBelow = effectiveBottom - triggerRect.bottom - gap - margin;
  const spaceAbove = triggerRect.top - effectiveTop - gap - margin;
  const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;
  const availableSpace = openUpward ? spaceAbove : spaceBelow;
  const maxHeight = Math.min(preferredMaxHeight, Math.max(120, Math.floor(availableSpace)));

  return {
    placement: openUpward ? 'top' : 'bottom',
    left: Math.round(left),
    width: safeWidth,
    top: openUpward ? undefined : Math.round(triggerRect.bottom + gap),
    bottom: openUpward ? Math.round(viewportHeight - triggerRect.top + gap) : undefined,
    maxHeight,
  };
}
