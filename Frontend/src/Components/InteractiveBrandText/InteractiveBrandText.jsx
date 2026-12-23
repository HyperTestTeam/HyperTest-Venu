import { Fragment, useRef } from "react";
import { nextInteractiveLetterColor } from "./interactiveBrandPalette.js";
import "./InteractiveBrandText.css";

function segmentWord(word) {
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word),
      ({ segment }) => segment
    );
  }
  return Array.from(word);
}

export default function InteractiveBrandText({
  eyebrow = "THE ZAYLOPE WAY",
  heading = "Discover. Share. Earn.",
  description = "Share what you love. Earn rewards on eligible purchases.",
}) {
  const previousColorsRef = useRef(new Map());
  const words = heading.split(/\s+/).filter(Boolean);

  return (
    <section
      className="interactive-brand-section"
      aria-labelledby="interactive-brand-title"
    >
      <div className="interactive-brand-shell">
        <p className="interactive-brand-eyebrow">{eyebrow}</p>
        <h2
          id="interactive-brand-title"
          className="interactive-brand-heading"
          aria-label={heading}
        >
          <span className="interactive-brand-line">
            {renderWords(words.slice(0, 1))}
          </span>
          <span className="interactive-brand-line interactive-brand-line--pair">
            {renderWords(words.slice(1))}
          </span>
        </h2>
        <p className="interactive-brand-description">{description}</p>
      </div>
    </section>
  );

  function renderWords(lineWords) {
    return lineWords.map((word, wordIndex) => (
      <Fragment key={`word-${wordIndex}-${word}`}>
        {wordIndex > 0 ? " " : null}
        <span className="interactive-brand-word">
          {segmentWord(word).map((character, characterIndex) => (
            <span
              key={`char-${wordIndex}-${characterIndex}-${character}`}
              className="interactive-brand-char"
              aria-hidden="true"
              onPointerEnter={(event) => {
                if (event.pointerType !== "mouse") return;

                const letter = event.currentTarget;
                const color = nextInteractiveLetterColor(
                  previousColorsRef.current.get(letter)
                );
                previousColorsRef.current.set(letter, color);
                letter.style.setProperty("--letter-color", color);
                letter.classList.add("is-hovered");
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") {
                  event.currentTarget.classList.remove("is-hovered");
                }
              }}
            >
              {character}
            </span>
          ))}
        </span>
      </Fragment>
    ));
  }
}
