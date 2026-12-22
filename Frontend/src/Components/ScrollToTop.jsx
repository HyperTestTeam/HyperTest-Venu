import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const SCROLL_STORAGE_KEY = 'zaylope:scroll_positions:v1';
const MAX_SAVED_ENTRIES = 60;

const publicPaths = new Set([
  '/',
  '/about',
  '/how-it-works',
  '/membership',
  '/register',
  '/privacy-policy',
  '/privacy',
  '/login',
]);

const getPosition = () => ({ x: window.scrollX || 0, y: window.scrollY || 0 });

export function readSavedScrollMap(storage) {
  if (!storage || typeof storage.getItem !== 'function') return new Map();
  try {
    const raw = storage.getItem(SCROLL_STORAGE_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map();
    const map = new Map();
    for (const [key, pos] of Object.entries(parsed)) {
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && pos.x >= 0 && pos.y >= 0) {
        map.set(key, { x: pos.x, y: pos.y });
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

export function writeSavedScrollMap(storage, map) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    const entries = [...map.entries()].slice(-MAX_SAVED_ENTRIES);
    const obj = Object.fromEntries(entries);
    storage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    /* Ignore restricted or full sessionStorage. */
  }
}

export function resolveScrollAction({ navigationType, outgoing, location, savedPosition }) {
  const samePathname = Boolean(outgoing && outgoing.pathname === location.pathname);
  const sameHash = Boolean(outgoing && outgoing.hash === location.hash);

  // Browser Back / Forward always restores the saved entry position when available.
  if (navigationType === 'POP') {
    if (savedPosition) return { type: 'restore', target: savedPosition };
    if (location.hash) return { type: 'hash' };
    return { type: 'none' };
  }

  // REPLACE on the same route (e.g., filters, tabs, query updates, auth normalization) keeps current scroll.
  if (navigationType === 'REPLACE' && samePathname && sameHash) {
    return { type: 'none' };
  }

  // Hash navigation scrolls to the anchor below the active sticky header.
  if (location.hash) {
    return { type: 'hash' };
  }

  // PUSH/REPLACE to a different pathname starts at the top of the destination.
  if (!samePathname) {
    return { type: 'top', target: { x: 0, y: 0 } };
  }

  return { type: 'none' };
}

function getHeaderOffset() {
  const header = document.querySelector('.af-header, .navbar');
  if (!header) return 0;
  const rect = header.getBoundingClientRect();
  return rect.bottom > 0 && rect.top <= 4 ? rect.height : 0;
}

function getAnchorPosition(hash) {
  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
  const target = document.getElementById(id);
  if (!target) return null;
  const offset = getHeaderOffset();
  return {
    x: 0,
    y: Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset - 12),
  };
}

function safeSessionStorage() {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

function scrollToTopInstant() {
  window.dispatchEvent(new Event('zaylope:cancel-restoration'));
  window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
}

// Single centralized, history-aware scroll manager for both public and dashboard routes.
// Uses Router location.key (since App uses BrowserRouter, not a data router) backed by sessionStorage.
export default function ScrollToTop() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const previousRef = useRef(null);
  const currentKeyRef = useRef(location.key);
  const latestPosRef = useRef({ x: 0, y: 0 });
  const positionsRef = useRef(null);
  const restoringRef = useRef(false);
  const capturedKeyRef = useRef(null);

  if (positionsRef.current === null) {
    positionsRef.current = readSavedScrollMap(safeSessionStorage());
  }

  useEffect(() => {
    const oldRestoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';

    const saveCurrent = () => {
      const key = currentKeyRef.current;
      if (!key || restoringRef.current) return;
      const pos = getPosition();
      latestPosRef.current = pos;
      positionsRef.current.set(key, pos);
      writeSavedScrollMap(safeSessionStorage(), positionsRef.current);
      capturedKeyRef.current = key;
    };

    const onScroll = () => {
      if (restoringRef.current) return;
      const pos = getPosition();
      latestPosRef.current = pos;
      const key = currentKeyRef.current;
      if (key) {
        positionsRef.current.set(key, pos);
      }
    };

    const onLinkClick = (event) => {
      if (
        event.defaultPrevented
        || event.button !== 0
        || event.metaKey
        || event.ctrlKey
        || event.shiftKey
        || event.altKey
      ) return;

      const link = event.target.closest?.('a[href]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;

      let url;
      try {
        url = new URL(link.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;

      // Capture outgoing route's exact scroll before Router transitions.
      saveCurrent();

      if (url.pathname !== window.location.pathname) return;

      if (!url.hash && (link.matches('.brand') || link.closest('.nav-links'))) {
        scrollToTopInstant();
        return;
      }

      if (url.search !== window.location.search || url.hash !== window.location.hash) return;

      if (url.hash) {
        const anchor = getAnchorPosition(url.hash);
        if (anchor) window.scrollTo({ left: anchor.x, top: anchor.y, behavior: 'instant' });
      } else if (publicPaths.has(url.pathname)) {
        scrollToTopInstant();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', saveCurrent);
    document.addEventListener('click', onLinkClick, true);

    return () => {
      history.scrollRestoration = oldRestoration;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', saveCurrent);
      document.removeEventListener('click', onLinkClick, true);
    };
  }, []);

  useLayoutEffect(() => {
    const outgoing = previousRef.current;
    // Save the outgoing entry's last tracked non-restoration position if not already captured on click.
    if (outgoing && capturedKeyRef.current !== outgoing.key) {
      positionsRef.current.set(outgoing.key, latestPosRef.current);
      writeSavedScrollMap(safeSessionStorage(), positionsRef.current);
    }

    capturedKeyRef.current = null;
    previousRef.current = location;
    currentKeyRef.current = location.key;

    const savedPosition = navigationType === 'POP' ? positionsRef.current.get(location.key) || null : null;
    const action = resolveScrollAction({ navigationType, outgoing, location, savedPosition });

    if (action.type === 'none') {
      restoringRef.current = false;
      latestPosRef.current = getPosition();
      return undefined;
    }

    if (action.type === 'top') {
      restoringRef.current = false;
      window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
      latestPosRef.current = { x: 0, y: 0 };
      return undefined;
    }

    let stopped = false;
    let frame = null;
    const previousOverflowAnchor = document.documentElement.style.overflowAnchor;
    let expectedY = getPosition().y;
    let lastScrollHeight = document.documentElement.scrollHeight;
    restoringRef.current = true;
    // Prevent CSS scroll anchoring from shifting scrollY when above-the-fold sections expand after POP.
    document.documentElement.style.overflowAnchor = 'none';

    const getDesired = () => (action.type === 'restore' ? action.target : getAnchorPosition(location.hash));

    const stop = () => {
      if (stopped) return;
      stopped = true;
      restoringRef.current = false;
      document.documentElement.style.overflowAnchor = previousOverflowAnchor;
      if (frame !== null) cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener('scroll', onRestoreScroll);
      latestPosRef.current = getPosition();
    };

    const apply = () => {
      if (stopped) return;
      const desired = getDesired();
      if (!desired) return;
      window.scrollTo({ left: desired.x, top: desired.y, behavior: 'instant' });
      const actual = getPosition();
      expectedY = actual.y;
      lastScrollHeight = document.documentElement.scrollHeight;
      latestPosRef.current = actual;
    };

    const schedule = () => {
      if (stopped) return;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        apply();
      });
    };

    const onRestoreScroll = () => {
      if (stopped || frame !== null) return;
      const currentY = getPosition().y;
      const currentHeight = document.documentElement.scrollHeight;
      // Treat a scroll jump with unchanged document height as direct user scrollbar interaction.
      if (Math.abs(currentY - expectedY) > 2 && Math.abs(currentHeight - lastScrollHeight) <= 1) {
        stop();
      }
    };

    const onKeyDown = (event) => {
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) stop();
    };

    const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(schedule) : null;
    const mutationObserver = 'MutationObserver' in window ? new MutationObserver(schedule) : null;

    apply();
    if (!stopped) {
      resizeObserver?.observe(document.body);
      const header = document.querySelector('.af-header, .navbar');
      if (header && action.type === 'hash') resizeObserver?.observe(header);
      mutationObserver?.observe(document.getElementById('root') || document.body, {
        childList: true,
        subtree: true,
      });
    }

    window.addEventListener('scroll', onRestoreScroll, { passive: true });
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('pointerdown', stop, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('zaylope:cancel-restoration', stop);

    return () => {
      stop();
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('pointerdown', stop);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('zaylope:cancel-restoration', stop);
    };
  }, [location, navigationType]);

  return null;
}
