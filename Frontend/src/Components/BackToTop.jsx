import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import './BackToTop.css';
import { documentScrollProgress, findFloatingPosition } from './floatingControlPosition.js';

const SHOW_AFTER = 400;
const OBSTACLES = [
  'main a', 'main button', 'main input', 'main select', 'main summary', '[role="button"]',
  '.home-below a', '.home-below button', '.home-below input', '.home-below select',
  '.home .connected-hero-primary', '.home .connected-hero-secondary', '.home .hero-link-control',
  '.home .hero-brand-badges', '.home .connected-hero-features', '.home-below .partner-logo',
  '.zp-registration-cta-content', '.zp-registration-cta-actions', '.zp-registration-cta-disclosure',
  '.how-next-copy', '.how-next-actions', '.how-next-disclosure', '.member-pass',
  '.zp-card-actions-wrap', '.zp-copy-manual-dialog[open]', '.zp-copy-error-note', '.zp-link-reason',
  '.zp-pagination-nav', '.zp-earnings-box', '.zp-product-title', '.zp-ecosystem-link',
  '.zp-ecosystem-hub', '.zp-ecosystem-start', '.zp-ecosystem-card', '.zp-ecosystem-completion',
  '.af-activity-table thead', '.af-activity-log-head', '.af-bottom', '.af-header', '.navbar-wrapper',
  'footer a', 'footer button', '.footer-socials', '.footer-bottom',
].join(',');
const BLOCKERS = 'dialog[open], [aria-modal="true"]:not(dialog), .nav-links.show-menu, .af-drawer, .z-sidebar-overlay';

export default function BackToTop({ scrollContainerRef = null, footerRef = null }) {
  const location = useLocation();
  const buttonRef = useRef(null);
  const scrolling = useRef(false);
  const gradientId = `back-to-top-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    const button = buttonRef.current;
    const ring = button.querySelector('.back-to-top-progress');
    const owner = window; // Sidebar scrolling must never affect document progress.
    const root = document.scrollingElement || document.documentElement;
    let frame = 0;
    let dirty = true;
    let staticRects = [];
    let pinnedNodes = [];
    let blocked = false;
    let size = 48;
    let edgeRight = 24;
    let edgeBottom = 24;
    scrolling.current = false;
    button.dataset.visible = 'false';
    button.tabIndex = -1;
    button.setAttribute('aria-hidden', 'true');

    const displayed = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
    const measure = () => {
      dirty = false;
      const css = getComputedStyle(button);
      size = parseFloat(css.width);
      // Computed scroll margins resolve safe-area env()/calc() without affecting layout.
      edgeRight = Math.max(0, parseFloat(css.scrollMarginRight) || 0);
      edgeBottom = Math.max(0, parseFloat(css.scrollMarginBottom) || 0);
      blocked = [...document.querySelectorAll(BLOCKERS)].some(displayed);
      const pinned = new WeakMap();
      const isPinned = node => {
        if (!node || node === document.body) return false;
        if (!pinned.has(node)) pinned.set(node, /^(fixed|sticky)$/.test(getComputedStyle(node).position) || isPinned(node.parentElement));
        return pinned.get(node);
      };
      staticRects = [];
      pinnedNodes = [];
      for (const node of document.querySelectorAll(OBSTACLES)) {
        if (button.contains(node) || node === button || !displayed(node)) continue;
        if (isPinned(node)) pinnedNodes.push(node);
        else {
          const r = node.getBoundingClientRect();
          staticRects.push({ left: r.left + owner.scrollX, right: r.right + owner.scrollX, top: r.top + owner.scrollY, bottom: r.bottom + owner.scrollY, width: r.width, height: r.height });
        }
      }
    };
    const update = () => {
      frame = 0;
      if (dirty) measure();
      const top = owner.scrollY;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const height = root.scrollHeight;
      ring.style.strokeDashoffset = String(100 * (1 - documentScrollProgress(top, height, root.clientHeight)));
      if (top <= 1) scrolling.current = false;
      let visible = top > SHOW_AFTER && !blocked;
      if (visible) {
        const obstacles = staticRects.filter(r => r.bottom > top && r.top < top + viewportHeight).map(r => ({ ...r, left: r.left - owner.scrollX, right: r.right - owner.scrollX, top: r.top - top, bottom: r.bottom - top }));
        // Only fixed/sticky controls need fresh measurements on ordinary scroll frames.
        obstacles.push(...pinnedNodes.map(node => node.getBoundingClientRect()));
        const position = findFloatingPosition(viewportWidth, viewportHeight, size, size, edgeBottom, obstacles, edgeRight);
        const left = viewportWidth - position.right - size;
        const y = viewportHeight - position.bottom - size;
        visible = !obstacles.some(r => left < r.right && left + size > r.left && y < r.bottom && y + size > r.top);
        const nextBottom = `${position.bottom}px`;
        if (button.style.bottom !== nextBottom) button.style.bottom = nextBottom;
        const nextTooltipBelow = y < 48 ? 'true' : 'false';
        if (button.dataset.tooltipBelow !== nextTooltipBelow) button.dataset.tooltipBelow = nextTooltipBelow;
      }
      const value = visible ? 'true' : 'false';
      if (button.dataset.visible !== value) {
        button.dataset.visible = value;
        button.tabIndex = visible ? 0 : -1;
        button.setAttribute('aria-hidden', String(!visible));
        if (!visible && document.activeElement === button) button.blur();
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const invalidate = () => { dirty = true; schedule(); };
    const interrupt = event => { if (!button.contains(event.target)) scrolling.current = false; };
    const observer = new ResizeObserver(invalidate);
    observer.observe(document.body);
    observer.observe(document.documentElement);
    if (footerRef?.current) observer.observe(footerRef.current);
    const mutations = new MutationObserver(records => {
      if (records.some(record => !button.contains(record.target))) invalidate();
    });
    mutations.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['open', 'aria-expanded', 'aria-hidden', 'aria-modal', 'hidden', 'class', 'style'] });
    owner.addEventListener('scroll', schedule, { passive: true });
    owner.addEventListener('resize', invalidate, { passive: true });
    owner.addEventListener('load', invalidate, true);
    owner.addEventListener('animationend', invalidate, true);
    for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scrollend']) owner.addEventListener(event, interrupt, { passive: true });
    schedule();
    return () => {
      observer.disconnect();
      mutations.disconnect();
      owner.removeEventListener('scroll', schedule);
      owner.removeEventListener('resize', invalidate);
      owner.removeEventListener('load', invalidate, true);
      owner.removeEventListener('animationend', invalidate, true);
      for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scrollend']) owner.removeEventListener(event, interrupt);
      cancelAnimationFrame(frame);
    };
  }, [location.key, scrollContainerRef, footerRef]);

  const scrollToTop = event => {
    event.currentTarget.blur();
    if (scrolling.current) return;
    scrolling.current = true;
    window.dispatchEvent(new Event('zaylope:cancel-restoration'));
    const owner = window;
    owner.scrollTo({ top: 0, left: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };

  const button = <button ref={buttonRef} type="button" className="back-to-top" data-visible="false"
    aria-label="Back to top" aria-hidden="true" tabIndex={-1} onClick={scrollToTop}>
    <svg className="back-to-top-ring" viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false">
      <defs><linearGradient id={gradientId} x1="3" y1="45" x2="45" y2="3" gradientUnits="userSpaceOnUse">
        <stop stopColor="var(--back-to-top-emerald)" /><stop offset="1" stopColor="var(--back-to-top-lime)" />
      </linearGradient></defs>
      <circle className="back-to-top-progress" cx="24" cy="24" r="21" pathLength="100" stroke={`url(#${gradientId})`} strokeWidth="2.5" strokeLinecap="round" strokeDasharray="100" strokeDashoffset="100" transform="rotate(-90 24 24)" />
    </svg>
    <ArrowUp className="back-to-top-arrow" size={22} strokeWidth={2.5} aria-hidden="true" />
  </button>;
  return typeof document === 'undefined' ? button : createPortal(button, document.body);
}
