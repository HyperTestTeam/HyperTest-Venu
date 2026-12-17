export const INTERACTIVE_LETTER_COLORS = Object.freeze([
  "#C1121F",
  "#2563EB",
  "#007A50",
  "#B45309",
  "#7C3AED",
  "#0369A1",
  "#BE185D",
  "#527A10",
]);

export function interactiveLetterColorAt(index) {
  return INTERACTIVE_LETTER_COLORS[index % INTERACTIVE_LETTER_COLORS.length];
}
