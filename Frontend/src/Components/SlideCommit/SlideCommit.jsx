import { useState, useRef, useEffect } from "react";
import "./SlideCommit.css";

export default function SlideCommit({
    label = "Slide to pay ₹599",
    loadingLabel = "Processing Payment...",
    doneLabel = "Payment Successful",
    loading = false,
    done = false,
    disabled = false,
    onCommit,
}) {
    const trackRef = useRef(null);
    const handleRef = useRef(null);
    const draggingRef = useRef(false);
    const startXRef = useRef(0);
    const maxOffsetRef = useRef(0);

    const [dragX, setDragX] = useState(0);
    const [maxOffset, setMaxOffset] = useState(0);
    const [isDragging, setIsDragging] = useState(false);

    const isLocked = loading || done || disabled;

    const measureMaxOffset = () => {
        if (!trackRef.current || !handleRef.current) return 0;
        const padding = 8; // 4px left + 4px right
        return Math.max(
            0,
            trackRef.current.clientWidth - handleRef.current.offsetWidth - padding
        );
    };

    const handlePointerDown = (e) => {
        if (isLocked) return;
        draggingRef.current = true;
        setIsDragging(true);
        const measured = measureMaxOffset();
        maxOffsetRef.current = measured;
        setMaxOffset(measured);
        startXRef.current = e.clientX - dragX;
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const handlePointerMove = (e) => {
        if (!draggingRef.current || isLocked) return;
        const measured = maxOffsetRef.current || measureMaxOffset();
        const nextX = Math.min(Math.max(0, e.clientX - startXRef.current), measured);
        setDragX(nextX);
    };

    const finishDrag = () => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        setIsDragging(false);

        const measured = maxOffsetRef.current || measureMaxOffset();
        const threshold = measured * 0.8;

        if (measured > 0 && dragX >= threshold) {
            setDragX(0);
            onCommit?.();
        } else {
            setDragX(0);
        }
    };

    const handleKeyDown = (e) => {
        if (isLocked) return;
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onCommit?.();
        }
    };

    // Reset drag offset if window resizes
    useEffect(() => {
        const onResize = () => {
            setDragX(0);
            setMaxOffset(measureMaxOffset());
        };
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    const progress = maxOffset > 0 ? Math.min(1, dragX / maxOffset) : 0;

    return (
        <div
            ref={trackRef}
            className={[
                "slide-commit",
                isDragging ? "slide-commit-dragging" : "",
                loading ? "slide-commit-loading" : "",
                done ? "slide-commit-done" : "",
                disabled ? "slide-commit-disabled" : "",
            ]
                .filter(Boolean)
                .join(" ")}
            role="button"
            tabIndex={isLocked ? -1 : 0}
            aria-label={label}
            aria-disabled={isLocked}
            onKeyDown={handleKeyDown}
        >
            {/* Dynamic emerald fill behind handle */}
            <div
                className="slide-commit-fill"
                style={{
                    width: loading || done ? "100%" : `calc(50px + ${dragX}px)`,
                }}
                aria-hidden="true"
            />

            {/* Track label */}
            <span
                className="slide-commit-label"
                style={{
                    opacity: loading || done ? 1 : Math.max(0.2, 1 - progress * 1.15),
                }}
            >
                {done ? doneLabel : loading ? loadingLabel : label}
            </span>

            {/* Draggable / Morphing Handle */}
            <div
                ref={handleRef}
                className="slide-commit-handle"
                style={{
                    transform:
                        loading || done
                            ? "translateX(0px)"
                            : `translateX(${dragX}px)`,
                }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
            >
                {loading ? (
                    <span className="slide-commit-spinner" aria-hidden="true" />
                ) : done ? (
                    <span className="slide-commit-check" aria-hidden="true">✓</span>
                ) : (
                    <span className="slide-commit-arrow" aria-hidden="true">→</span>
                )}
            </div>
        </div>
    );
}
