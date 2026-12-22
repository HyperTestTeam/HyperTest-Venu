import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import './BackToTop.css';
import { findFloatingPosition } from './floatingControlPosition.js';

const SHOW_AFTER = 400;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function BackToTop({ scrollContainerRef = null, footerRef = null }) {
  const location = useLocation();
  const buttonRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [bottomOffset, setBottomOffset] = useState(null);
  const [rightOffset, setRightOffset] = useState(24);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)');
    const getOwner = () => window;
    let owner = getOwner();
    let frame = 0;

    const readPosition = () => owner === window ? window.scrollY : owner.scrollTop;
    const updatePosition = () => {
      frame = 0;
      const button = buttonRef.current;
      const legalSection = footerRef?.current?.querySelector('.footer-bottom');
      if (!button || !legalSection) {
        setBottomOffset(null);
        return;
      }

      const mobileDashboard = media.matches && scrollContainerRef?.current;
      const safeBottom = parseFloat(getComputedStyle(button).getPropertyValue('--back-to-top-safe-bottom')) || 0;
      const normalBottom = (mobileDashboard ? 80 : 24) + safeBottom;
      const buttonBounds = button.getBoundingClientRect();
      const buttonWidth = buttonBounds.width || 48;
      const buttonHeight = buttonBounds.height || 48;
      const normalTop = window.innerHeight - normalBottom - buttonHeight;
      const normalLeft = window.innerWidth - 24 - buttonWidth;
      const normalRight = window.innerWidth - 24;
      const legalBounds = legalSection.getBoundingClientRect();
      const overlapsHorizontally = normalLeft < legalBounds.right && normalRight > legalBounds.left;
      const clearance = 16;

      let nextBottom = normalBottom;
      if (overlapsHorizontally && legalBounds.top < normalTop + clearance && legalBounds.bottom > 0) {
        nextBottom = Math.max(normalBottom, window.innerHeight - legalBounds.top + clearance);
        nextBottom = Math.min(nextBottom, Math.max(normalBottom, window.innerHeight - buttonHeight - clearance));
      }

      const activity = document.querySelector('.af-activity-page');
      const main = document.querySelector('.af-main');
      const footerObstacles = [...(footerRef?.current?.querySelectorAll('a, .footer-socials, .footer-bottom') || [])];
      const headerObstacles = [...document.querySelectorAll('.af-header')];
      const baseObstacles = [...document.querySelectorAll('.af-bottom'), ...footerObstacles, ...headerObstacles];
      const isVisibleNode = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
      const toRects = nodes => nodes.filter(isVisibleNode).map(node => node.getBoundingClientRect());
      const requiredNodes = activity
        ? [...activity.querySelectorAll('button, a, summary, select, input, dialog[open], .af-export-menu[open], .zp-pagination-nav, .af-activity-table thead, .af-activity-log-head'), ...baseObstacles]
        : [
            ...(main?.querySelectorAll('.zp-card-actions-wrap, .zp-copy-error-note, .zp-link-reason, .zp-manual-copy, .zp-pagination-nav, .zp-ecosystem-link, .zp-ecosystem-hub, .zp-ecosystem-start, .zp-ecosystem-card, .zp-ecosystem-completion') || []),
            ...baseObstacles,
          ];
      const requiredObstacles = toRects(requiredNodes);
      const preferredNodes = activity
        ? requiredNodes
        : [...requiredNodes, ...(main?.querySelectorAll('.zp-earnings-box, .zp-product-title') || [])];
      const preferredObstacles = activity ? requiredObstacles : toRects(preferredNodes);
      const preferredStart = activity ? normalBottom : nextBottom;
      let position = findFloatingPosition(
        window.innerWidth,
        window.innerHeight,
        buttonWidth,
        buttonHeight,
        preferredStart,
        preferredObstacles,
      );
      if (!activity && position.bottom === preferredStart && position.right === 24) {
        // On very short narrow screens (e.g. 320x568), prioritize clearing actions and error text over secondary content.
        const preferredHit = preferredObstacles.some(rect => {
          const left = window.innerWidth - 24 - buttonWidth;
          const top = window.innerHeight - preferredStart - buttonHeight;
          return rect.bottom > 0 && rect.top < window.innerHeight && left < rect.right + 12 && left + buttonWidth > rect.left - 12 && top < rect.bottom + 12 && top + buttonHeight > rect.top - 12;
        });
        if (preferredHit) {
          position = findFloatingPosition(
            window.innerWidth,
            window.innerHeight,
            buttonWidth,
            buttonHeight,
            preferredStart,
            requiredObstacles,
          );
        }
      }
      nextBottom = position.bottom;
      setRightOffset(current => current === position.right ? current : position.right);
      setBottomOffset(current => current === null || Math.abs(current - nextBottom) > 0.5 ? nextBottom : current);
    };
    const update = () => {
      setVisible(readPosition() > SHOW_AFTER);
      if (!frame) frame = requestAnimationFrame(updatePosition);
    };
    const attach = () => {
      owner.removeEventListener('scroll', update);
      owner = getOwner();
      owner.addEventListener('scroll', update, { passive: true });
      update();
    };

    const resize = () => {
      attach();
      updatePosition();
    };

    attach();
    media.addEventListener('change', attach);
    window.addEventListener('resize', resize, { passive: true });
    const observer = footerRef?.current && 'ResizeObserver' in window ? new ResizeObserver(updatePosition) : null;
    observer?.observe(footerRef.current);
    const legalSection = footerRef?.current?.querySelector('.footer-bottom');
    if (legalSection) observer?.observe(legalSection);
    const activity = document.querySelector('.af-activity-page');
    const main = document.querySelector('.af-main');
    const observedRoot = activity || main;
    if (observedRoot) observer?.observe(observedRoot);
    const mutations = observedRoot ? new MutationObserver(update) : null;
    mutations?.observe(observedRoot, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'aria-expanded'] });
    return () => {
      mutations?.disconnect();
      owner.removeEventListener('scroll', update);
      media.removeEventListener('change', attach);
      window.removeEventListener('resize', resize);
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [location.key, scrollContainerRef, footerRef]);

  const scrollToTop = () => {
    const owner = window;
    window.dispatchEvent(new Event('zaylope:cancel-restoration'));
    owner.scrollTo({ top: 0, left: 0, behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
  };

  const button = (
    <button
      ref={buttonRef}
      type="button"
      className={`back-to-top${scrollContainerRef ? ' back-to-top-dashboard' : ''}`}
      data-visible={visible ? 'true' : 'false'}
      style={bottomOffset === null ? undefined : { '--back-to-top-bottom': `${bottomOffset}px`, right: `${rightOffset}px` }}
      aria-label="Back to top"
      title="Back to top"
      tabIndex={visible ? 0 : -1}
      onClick={event => {
        // The control lives in the footer; releasing focus prevents the
        // browser from keeping the footer in view while the owner scrolls.
        event.currentTarget.blur();
        scrollToTop();
      }}
    >
      <ArrowUp size={20} strokeWidth={1.8} aria-hidden="true" />
    </button>
  );

  return typeof document === 'undefined' ? button : createPortal(button, document.body);
}
