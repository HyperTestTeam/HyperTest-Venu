import { useState, useEffect } from "react";
import "./TechText.css";

export default function TechText({
    text = "ZayloPe",
    accentStart = 5,
    className = "",
}) {
    const [activeIndex, setActiveIndex] = useState(null);
    const [kickedIndex, setKickedIndex] = useState(null);
    const [sweepIndex, setSweepIndex] = useState(0);

    const chars = Array.from(text);

    // Gentle automatic sweep when pointer is away
    useEffect(() => {
        if (activeIndex !== null) return;

        const interval = setInterval(() => {
            setSweepIndex((prev) => (prev + 1) % chars.length);
        }, 700);

        return () => clearInterval(interval);
    }, [activeIndex, chars.length]);

    const handleKick = (index) => {
        setKickedIndex(index);
        setTimeout(() => {
            setKickedIndex((curr) => (curr === index ? null : curr));
        }, 420);
    };

    return (
        <span
            className={`tech-text ${className}`}
            aria-label={text}
            onMouseLeave={() => setActiveIndex(null)}
        >
            <span className="tech-text-guides" aria-hidden="true">
                <span className="tech-guide-top" />
                <span className="tech-guide-base" />
            </span>

            {chars.map((char, index) => {
                const isAccent = accentStart !== null && index >= accentStart;
                const isSelected =
                    activeIndex !== null
                        ? activeIndex === index
                        : sweepIndex === index;
                const isKicked = kickedIndex === index;

                return (
                    <span
                        key={`${char}-${index}`}
                        className={[
                            "tech-char",
                            isAccent ? "tech-char-accent" : "",
                            isSelected ? "tech-char-active" : "",
                            isKicked ? "tech-char-kicked" : "",
                        ]
                            .filter(Boolean)
                            .join(" ")}
                        style={{ "--char-delay": `${index * 70}ms` }}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => handleKick(index)}
                    >
                        <span className="tech-char-outline" aria-hidden="true">
                            {char}
                        </span>
                        <span className="tech-char-fill">{char}</span>

                        {isSelected && (
                            <span className="tech-selection-box" aria-hidden="true">
                                <span className="tech-speck tech-speck-1" />
                                <span className="tech-speck tech-speck-2" />
                            </span>
                        )}
                    </span>
                );
            })}
        </span>
    );
}
