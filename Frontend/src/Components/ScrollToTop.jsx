import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const pagePaths = new Set([
  '/',
  '/about',
  '/how-it-works',
  '/membership',
  '/register',
  '/privacy-policy',
  '/privacy',
  '/login',
]);

const getPosition = () => ({ x: window.scrollX, y: window.scrollY });

function getAnchorPosition(hash) {
  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }

  const target = document.getElementById(id);
  if (!target) return null;

  const header = document.querySelector('.navbar');
  const offset = header?.getBoundingClientRect().height ?? 0;
  return {
    x: 0,
    y: Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset - 12),
  };
}

function scrollToTop() {
  window.dispatchEvent(new Event('zaylope:cancel-restoration'));
  window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
}

export default function ScrollToTop() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const previous = useRef(null);
  const latest = useRef({ x: 0, y: 0 });
  const positions = useRef(new Map());
  const captured = useRef(null);

  useEffect(() => {
    const oldRestoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';

    const track = () => {
      latest.current = getPosition();
    };
    const remember = () => {
      if (!previous.current) return;
      positions.current.set(previous.current.key, getPosition());
      captured.current = previous.current.key;
    };
    const onLinkClick = event => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) return;

      const link = event.target.closest?.('a[href]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;

      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      remember();

      if (url.pathname !== window.location.pathname) {
        if (!url.hash && pagePaths.has(url.pathname)) scrollToTop();
        return;
      }

      if (
        !url.hash &&
        (link.matches('.brand') || link.closest('.nav-links'))
      ) {
        scrollToTop();
        return;
      }

      if (
        url.search !== window.location.search ||
        url.hash !== window.location.hash
      ) return;

      if (url.hash) {
        const anchor = getAnchorPosition(url.hash);
        if (anchor) window.scrollTo({ left: anchor.x, top: anchor.y, behavior: 'instant' });
      } else if (pagePaths.has(url.pathname)) {
        scrollToTop();
      }
    };

    window.addEventListener('scroll', track, { passive: true });
    window.addEventListener('pagehide', remember);
    window.addEventListener('popstate', remember);
    document.addEventListener('click', onLinkClick, true);

    return () => {
      history.scrollRestoration = oldRestoration;
      window.removeEventListener('scroll', track);
      window.removeEventListener('pagehide', remember);
      window.removeEventListener('popstate', remember);
      document.removeEventListener('click', onLinkClick, true);
    };
  }, []);

  useLayoutEffect(() => {
    const outgoing = previous.current;
    if (outgoing && captured.current !== outgoing.key) {
      positions.current.set(outgoing.key, latest.current);
    }
    captured.current = null;
    previous.current = location;

    const touchesPublicPage =
      pagePaths.has(outgoing?.pathname) || pagePaths.has(location.pathname);
    if (!touchesPublicPage) return;

    const unchangedPage =
      outgoing?.pathname === location.pathname && outgoing?.hash === location.hash;
    if (unchangedPage && navigationType !== 'POP') return;

    const saved = navigationType === 'POP' ? positions.current.get(location.key) : null;
    if (unchangedPage && !saved) return;

    let stopped = false;
    let frame;
    const apply = () => {
      if (stopped) return;
      const desired = saved || (location.hash ? getAnchorPosition(location.hash) : { x: 0, y: 0 });
      if (!desired) return;
      window.scrollTo({ left: desired.x, top: desired.y, behavior: 'instant' });
      latest.current = getPosition();
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    };
    const stop = () => {
      stopped = true;
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
    const onKeyDown = event => {
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) stop();
    };
    const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(schedule) : null;
    const mutationObserver = location.hash ? new MutationObserver(schedule) : null;

    apply();
    if (saved || location.hash) {
      resizeObserver?.observe(document.body);
      mutationObserver?.observe(document.getElementById('root') || document.body, {
        childList: true,
        subtree: true,
      });
    }
    const header = document.querySelector('.navbar');
    if (header && location.hash) resizeObserver?.observe(header);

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
