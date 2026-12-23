const unavailable = /^(?:n\/?a|not applicable|not available|unavailable|unknown|undefined|null|[-–—]+)$/i;
const standardSizes = ['4XS', 'XXXS', '3XS', 'XXS', '2XS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL', '6XL', '7XL', '8XL', '9XL', '10XL'];
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const ordinaryValues = new Set(['silk', 'leather', 'watch', 'cotton', 'linen', 'polyester', 'denim', 'wool', 'rayon', 'nylon', 'satin', 'velvet', 'chiffon', 'georgette', 'viscose', 'fashion', 'accessories', 'electronics']);

export function meaningfulSpecificationValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(meaningfulSpecificationValue).filter(Boolean).join(', ');
  if (typeof value !== 'string') return '';
  const text = value.trim();
  return unavailable.test(text) ? '' : text;
}

export function parseProductSizes(value) {
  const seen = new Set();
  return meaningfulSpecificationValue(value).split(/[,;|\n]+/).map(part => part.trim()).filter(part => {
    if (!meaningfulSpecificationValue(part) || seen.has(part.toLowerCase())) return false;
    seen.add(part.toLowerCase());
    return true;
  }).map(label => {
    const upper = label.toUpperCase();
    if (standardSizes.includes(upper)) return upper;
    if (/^(free|one) size$/i.test(label)) return label.replace(/\b\w/g, char => char.toUpperCase());
    return label;
  }).sort((a, b) => {
    const ageSize = label => {
      const match = label.match(/^(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(years?|yrs?|months?|mos?|y|m|t)$/i);
      if (!match) return null;
      const unit = match[3].toLowerCase();
      const months = unit.startsWith('m') ? 1 : 12;
      return {
        start: Number(match[1]) * months,
        end: Number(match[2] || match[1]) * months,
      };
    };
    const rank = label => standardSizes.includes(label) ? 0
      : /^\d+(?:\.\d+)?$/.test(label) ? 1
        : ageSize(label) ? 2
          : /^(?:UK|US|EU)\s*\d/i.test(label) ? 3
            : 4;
    const group = rank(a) - rank(b);
    if (group) return group;
    if (rank(a) === 0) return standardSizes.indexOf(a) - standardSizes.indexOf(b);
    if (rank(a) === 1) return collator.compare(a, b);
    if (rank(a) === 2) {
      const ageA = ageSize(a);
      const ageB = ageSize(b);
      return ageA.start - ageB.start || ageA.end - ageB.end;
    }
    if (rank(a) === 3) {
      const regionalSize = label => label.match(/^(UK|US|EU)\s*(\d+(?:\.\d+)?)/i);
      const regionalA = regionalSize(a);
      const regionalB = regionalSize(b);
      return regionalA[1].toLowerCase() === regionalB[1].toLowerCase()
        ? Number(regionalA[2]) - Number(regionalB[2])
        : 0;
    }
    return 0;
  });
}

export function specificationDisplayValue({ key, label, value }) {
  const text = meaningfulSpecificationValue(value);
  if (/brand|model|sku|identifier|serial|part.?number/i.test(`${key} ${label}`)) return text;
  return ordinaryValues.has(text) ? text[0].toUpperCase() + text.slice(1) : text;
}
