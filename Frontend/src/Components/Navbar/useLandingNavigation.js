import { useEffect } from 'react';

// Landing-page anchors scroll independently; the Home route owns the active nav state.
export default function useLandingNavigation(location, headerRef) {
    useEffect(() => {
        if (location.pathname !== '/') return;
        let frame = 0;
        let pendingHash = Boolean(location.hash || window.location.hash);
        const originalMargins = new Map();
        const measure = () => {
            frame = 0;
            const height = headerRef.current?.getBoundingClientRect().height || 72;
            document.querySelectorAll('section[id], h1[id], h2[id], h3[id]').forEach((target) => {
                if (!originalMargins.has(target)) originalMargins.set(target, target.style.scrollMarginTop);
                target.style.scrollMarginTop = `${height + 16}px`;
            });
            if (pendingHash) {
                let target;
                try { target = document.getElementById(decodeURIComponent(window.location.hash.slice(1))); } catch { /* Ignore malformed anchors. */ }
                if (target) {
                    pendingHash = false;
                    window.dispatchEvent(new Event("zaylope:cancel-restoration"));
                    window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - height - 16), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
                }
            }
        };
        const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
        const hash = () => { pendingHash = Boolean(window.location.hash); schedule(); };
        const observer = new MutationObserver(schedule);
        observer.observe(document.getElementById('root'), { childList: true, subtree: true });
        const resize = new ResizeObserver(schedule);
        if (headerRef.current) resize.observe(headerRef.current);
        window.addEventListener('hashchange', hash);
        window.addEventListener('popstate', hash);
        schedule();
        return () => {
            cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect();
            window.removeEventListener('hashchange', hash);
            window.removeEventListener('popstate', hash);
            originalMargins.forEach((value, target) => { target.style.scrollMarginTop = value; });
        };
    }, [location.pathname, location.hash, location.key, headerRef]);
}
