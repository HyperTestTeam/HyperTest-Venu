import { useEffect, useRef } from "react";
import { interactiveLetterColorAt } from "./interactiveBrandPalette.js";
import "./InteractiveBrandText.css";

const WORDS = ["Discover.", "Share.", "Earn."];
const CHAR_EASE = "cubic-bezier(0.6, 0.4, 0, 1)";
const GRAPHEME_SEGMENTER =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function segmentWord(word) {
  if (GRAPHEME_SEGMENTER) {
    return Array.from(GRAPHEME_SEGMENTER.segment(word), ({ segment }) => segment);
  }
  return Array.from(word);
}

export default function InteractiveBrandText({
  eyebrow = "THE ZAYLOPE EXPERIENCE",
  heading = "Discover. Share. Earn.",
  description = "Turn everyday recommendations into earning opportunities.",
}) {
  const sectionRef = useRef(null);
  const characterRefs = useRef([]);
  const timersRef = useRef(new Set());
  const animationsRef = useRef(new Map());
  const hoverTimersRef = useRef(new Map());
  const animatedOnceRef = useRef(false);
  const animateCharacterRef = useRef(() => {});
  const restoreCharacterRef = useRef(() => {});
  const words = heading.includes("Discover.")
    ? WORDS
    : heading.split(/\s+/).filter(Boolean);
  const segmentedWords = words.map(segmentWord);
  const wordCharacterStarts = segmentedWords.reduce((starts, characters, wordIndex) => {
    starts.push(
      wordIndex === 0
        ? 0
        : starts[wordIndex - 1] + segmentedWords[wordIndex - 1].length
    );
    return starts;
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return undefined;

    const timers = timersRef.current;
    const animations = animationsRef.current;
    const hoverTimers = hoverTimersRef.current;
    const schedule = (callback, delay) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        callback();
      }, delay);
      timers.add(timer);
      return timer;
    };
    const cancelTimer = (timer) => {
      if (!timer) return;
      window.clearTimeout(timer);
      timers.delete(timer);
    };

    const prefersReducedMotion = () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const cancelCharacterAnimations = (character) => {
      const glyph = character.querySelector(".interactive-brand-glyph");
      const activeAnimation = animations.get(glyph);
      if (activeAnimation) {
        activeAnimation.cancel();
        animations.delete(glyph);
      }
      if (glyph) {
        glyph.style.willChange = "";
      }
      const hoverTimer = hoverTimers.get(character);
      if (hoverTimer) {
        cancelTimer(hoverTimer);
        hoverTimers.delete(character);
      }
    };

    const animateCharacter = (character) => {
      if (!character || prefersReducedMotion()) return;

      cancelCharacterAnimations(character);
      character.classList.add("interactive-brand-char--hover");
      const glyph = character.querySelector(".interactive-brand-glyph");

      if (glyph && typeof glyph.animate === "function") {
        const characterIndex = Number(character.dataset.characterIndex || 0);
        const direction = characterIndex % 2 === 0 ? 1 : -1;
        const secondDirection = characterIndex % 3 === 0 ? 1 : -1;
        glyph.style.willChange = "transform";
        const animation = glyph.animate(
          [
            { transform: "translate3d(0, 0, 0) rotate(0deg)", offset: 0 },
            { transform: `translate3d(${direction * 4}px, ${-4}px, 0) rotate(${direction * -3}deg)`, offset: 0.22 },
            { transform: `translate3d(${secondDirection * -3}px, ${3}px, 0) rotate(${secondDirection * 2}deg)`, offset: 0.48 },
            { transform: `translate3d(${direction * 3}px, ${-2}px, 0) rotate(${direction * -2}deg)`, offset: 0.72 },
            { transform: "translate3d(0, 0, 0) rotate(0deg)", offset: 1 },
          ],
          { duration: 300, easing: CHAR_EASE, fill: "none" }
        );
        animations.set(glyph, animation);
        animation.finished
          .catch(() => undefined)
          .finally(() => {
            if (animations.get(glyph) === animation) {
              animations.delete(glyph);
            }
            glyph.style.willChange = "";
          });
      }
    };

    const startCharacterRestore = (character) => {
      if (!character) return;
      const existingTimer = hoverTimers.get(character);
      if (existingTimer) {
        cancelTimer(existingTimer);
        hoverTimers.delete(character);
      }
      const restoreTimer = schedule(() => {
        hoverTimers.delete(character);
        character.classList.remove("interactive-brand-char--hover");
        if (!character.classList.contains("interactive-brand-char--seq")) {
          return;
        }
      }, 800);
      hoverTimers.set(character, restoreTimer);
    };

    animateCharacterRef.current = animateCharacter;
    restoreCharacterRef.current = startCharacterRestore;

    const runReveal = () => {
      if (animatedOnceRef.current || prefersReducedMotion()) return;
      animatedOnceRef.current = true;

      const characters = characterRefs.current.filter(Boolean);
      characters.forEach((character, index) => {
        const activateDelay = index * 48;
        schedule(() => {
          if (!character.classList.contains("interactive-brand-char--hover")) {
            character.classList.add("interactive-brand-char--seq");
          }
        }, activateDelay);
        schedule(() => {
          if (!character.classList.contains("interactive-brand-char--hover")) {
            character.classList.remove("interactive-brand-char--seq");
          }
        }, 1200 + index * 25);
      });
    };

    if (prefersReducedMotion()) {
      animatedOnceRef.current = true;
      return () => {
        animateCharacterRef.current = () => {};
        restoreCharacterRef.current = () => {};
        timers.forEach((timer) => window.clearTimeout(timer));
        timers.clear();
        hoverTimers.forEach((timer) => window.clearTimeout(timer));
        hoverTimers.clear();
        animations.forEach((animation, glyph) => {
          animation.cancel();
          glyph.style.willChange = "";
        });
        animations.clear();
      };
    }

    if (typeof window.IntersectionObserver !== "function") {
      runReveal();
      return () => {
        animateCharacterRef.current = () => {};
        restoreCharacterRef.current = () => {};
        timers.forEach((timer) => window.clearTimeout(timer));
        timers.clear();
        hoverTimers.forEach((timer) => window.clearTimeout(timer));
        hoverTimers.clear();
        animations.forEach((animation, glyph) => {
          animation.cancel();
          glyph.style.willChange = "";
        });
        animations.clear();
      };
    } else {
      const observer = new window.IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            runReveal();
            observer.disconnect();
          }
        },
        { threshold: 0.4 }
      );
      observer.observe(section);

      return () => {
        observer.disconnect();
        animateCharacterRef.current = () => {};
        restoreCharacterRef.current = () => {};
        timers.forEach((timer) => window.clearTimeout(timer));
        timers.clear();
        hoverTimers.forEach((timer) => window.clearTimeout(timer));
        hoverTimers.clear();
        animations.forEach((animation, glyph) => {
          animation.cancel();
          glyph.style.willChange = "";
        });
        animations.clear();
      };
    }

  }, []);

  return (
    <section
      ref={sectionRef}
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
            {renderWords([0])}
          </span>
          <span className="interactive-brand-line interactive-brand-line--pair">
            {renderWords(words.slice(1).map((_, index) => index + 1))}
          </span>
        </h2>
        <p className="interactive-brand-description">{description}</p>
      </div>
    </section>
  );

  function renderWords(wordIndexes) {
    return wordIndexes.map((wordIndex) => (
      <span className="interactive-brand-word" key={`word-${wordIndex}-${words[wordIndex]}`}>
        {segmentedWords[wordIndex].map((character, characterOffset) => {
          const currentIndex = wordCharacterStarts[wordIndex] + characterOffset;
          return (
            <span
              ref={(element) => {
                characterRefs.current[currentIndex] = element;
              }}
              key={`char-${wordIndex}-${characterOffset}-${character}`}
              className="interactive-brand-char"
              data-character-index={currentIndex}
              style={{ "--letter-color": interactiveLetterColorAt(currentIndex) }}
              aria-hidden="true"
              onPointerEnter={(event) => {
                if (
                  event.pointerType === "mouse" &&
                  typeof window.matchMedia === "function" &&
                  window.matchMedia(
                    "(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)"
                  ).matches
                ) {
                  animateCharacterRef.current(event.currentTarget);
                }
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") {
                  restoreCharacterRef.current(event.currentTarget);
                }
              }}
              onPointerUp={(event) => {
                if (
                  (event.pointerType === "touch" || event.pointerType === "pen") &&
                  typeof window.matchMedia === "function" &&
                  window.matchMedia("(prefers-reduced-motion: no-preference)").matches
                ) {
                  animateCharacterRef.current(event.currentTarget);
                  restoreCharacterRef.current(event.currentTarget);
                }
              }}
              onPointerCancel={(event) => {
                if (event.pointerType === "touch" || event.pointerType === "pen") {
                  restoreCharacterRef.current(event.currentTarget);
                }
              }}
            >
              <span className="interactive-brand-glyph">{character}</span>
            </span>
          );
        })}
      </span>
    ));
  }
}
