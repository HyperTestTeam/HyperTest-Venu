import { useRef } from "react";
import "./DepthText.css";

const DEPTH_LAYERS = [5, 4, 3, 2, 1];

export default function DepthText({
    prefix = "Zaylo",
    accent = "Pe",
    className = "",
}) {
    const containerRef = useRef(null);

    const handlePointerMove = (e) => {
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        const clampedX = Math.max(-1.5, Math.min(1.5, relX));
        const clampedY = Math.max(-1.5, Math.min(1.5, relY));
        el.style.setProperty("--dx", `${clampedX.toFixed(3)}`);
        el.style.setProperty("--dy", `${clampedY.toFixed(3)}`);
    };

    const handlePointerLeave = () => {
        const el = containerRef.current;
        if (!el) return;
        el.style.setProperty("--dx", "0.35");
        el.style.setProperty("--dy", "0.35");
    };

    return (
        <span
            ref={containerRef}
            className={`depth-text ${className}`}
            aria-label={`${prefix}${accent}`}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
        >
            {DEPTH_LAYERS.map((layer) => (
                <span
                    key={layer}
                    className={`depth-layer depth-layer-${layer}`}
                    style={{ "--depth": layer }}
                    aria-hidden="true"
                >
                    <span>{prefix}</span>
                    <span>{accent}</span>
                </span>
            ))}

            <span className="depth-face">
                <span className="depth-prefix">{prefix}</span>
                <span className="depth-accent">{accent}</span>
            </span>
        </span>
    );
}
