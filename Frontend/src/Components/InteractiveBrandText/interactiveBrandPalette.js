export const INTERACTIVE_LETTER_COLORS = Object.freeze([
  "#006644",
  "#006D77",
  "#1D4ED8",
  "#805500",
]);

export function nextInteractiveLetterColor(previousColor, random = Math.random) {
  const choices = INTERACTIVE_LETTER_COLORS.filter(
    (color) => color !== previousColor
  );
  const choiceIndex = Math.min(
    Math.floor(random() * choices.length),
    choices.length - 1
  );
  return choices[choiceIndex];
}
