import { memo, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import BrandLogo from '../../../Components/BrandLogo/BrandLogo';
import SectionHeader from '../components/AffiliateSectionHeader';
import { affiliatePath } from '../DashboardCompat';
import backgroundUrl from '../../../assets/ecosystem/ecosystem-background.svg';
import storeArt from '../../../assets/ecosystem/ecosystem-store.svg';
import dealsArt from '../../../assets/ecosystem/ecosystem-deals.svg';
import shareArt from '../../../assets/ecosystem/ecosystem-share.svg';
import earningsArt from '../../../assets/ecosystem/ecosystem-earnings.svg';
import activityArt from '../../../assets/ecosystem/ecosystem-activity.svg';
import learningArt from '../../../assets/ecosystem/ecosystem-learning.svg';
import './ZayloPeEcosystem.css';

// Paths mirror src/assets/ecosystem/ecosystem-connections.svg (viewBox 0 0 1000 360)
// so each animated connector meets its radial illustration center with zero drift.
const ECOSYSTEM_NODES = Object.freeze([
  {
    id: 'store',
    label: 'Zaylo Store',
    description: 'Product catalog',
    route: 'store',
    art: storeArt,
    positionClass: 'is-top-left',
    labelAbove: true,
    path: 'M500 180 Q220 180 220 60',
  },
  {
    id: 'deals',
    label: 'Flash Deals',
    description: 'Time-limited offers',
    route: 'flash-deals',
    art: dealsArt,
    positionClass: 'is-top-right',
    labelAbove: true,
    path: 'M500 180 Q780 180 780 60',
  },
  {
    id: 'share',
    label: 'Copy & Share',
    description: 'Create affiliate links',
    route: 'store',
    art: shareArt,
    positionClass: 'is-mid-left',
    labelAbove: false,
    path: 'M500 180 Q100 180 100 180',
  },
  {
    id: 'earnings',
    label: 'My Earnings',
    description: 'Track payouts',
    route: 'earnings',
    art: earningsArt,
    positionClass: 'is-mid-right',
    labelAbove: false,
    path: 'M500 180 Q900 180 900 180',
  },
  {
    id: 'activity',
    label: 'My Activity',
    description: 'Saved links',
    route: 'activity',
    art: activityArt,
    positionClass: 'is-bottom-left',
    labelAbove: false,
    path: 'M500 180 Q220 180 220 300',
  },
  {
    id: 'learning',
    label: 'Learn & Grow',
    description: 'Learning Centre',
    route: 'learning',
    art: learningArt,
    positionClass: 'is-bottom-right',
    labelAbove: false,
    path: 'M500 180 Q780 180 780 300',
  },
]);

function ZayloPeEcosystem() {
  const sectionId = useId();
  const sectionRef = useRef(null);
  const [activeId, setActiveId] = useState('');
  const [entered, setEntered] = useState(() => {
    if (typeof window === 'undefined') return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return true;
    return !('IntersectionObserver' in window);
  });

  useEffect(() => {
    if (entered) return undefined;
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -24px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [entered]);

  return (
    <section className="af-section zp-ecosystem-section" aria-label="Explore ZayloPe" id={sectionId}>
      <SectionHeader title="Explore ZayloPe" />

      <div
        ref={sectionRef}
        className={`zp-ecosystem${entered ? ' is-entered' : ''}${activeId ? ' has-active' : ''}`}
      >
        <img
          className="zp-ecosystem-bg"
          src={backgroundUrl}
          alt=""
          aria-hidden="true"
          width={1200}
          height={400}
          loading="lazy"
          decoding="async"
        />

        <p className="zp-ecosystem-subtitle">Discover. Share. Earn. Grow.</p>

        <div className="zp-ecosystem-stage">
          <svg
            className="zp-ecosystem-links"
            viewBox="0 0 1000 360"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            {ECOSYSTEM_NODES.map((node, index) => (
              <path
                key={node.id}
                d={node.path}
                pathLength="1"
                vectorEffect="non-scaling-stroke"
                data-node={node.id}
                className={activeId === node.id ? 'is-active' : (activeId ? 'is-dimmed' : undefined)}
                style={{ '--eco-delay': `${index * 45}ms` }}
              />
            ))}
          </svg>

          <div className="zp-ecosystem-hub" aria-hidden="true">
            <BrandLogo linked={false} width={144} />
          </div>

          <ul className="zp-ecosystem-nodes">
            {ECOSYSTEM_NODES.map((node, index) => (
              <li
                key={node.id}
                className={`zp-ecosystem-node ${node.positionClass}${node.labelAbove ? ' has-label-above' : ''}`}
                style={{ '--eco-delay': `${index * 50}ms` }}
              >
                <Link
                  to={affiliatePath(node.route)}
                  className="zp-ecosystem-link"
                  aria-label={`${node.label} — ${node.description}`}
                  onMouseEnter={() => setActiveId(node.id)}
                  onMouseLeave={() => setActiveId((current) => (current === node.id ? '' : current))}
                  onFocus={() => setActiveId(node.id)}
                  onBlur={() => setActiveId((current) => (current === node.id ? '' : current))}
                >
                  <span className="zp-ecosystem-art">
                    <img
                      src={node.art}
                      alt=""
                      width={76}
                      height={76}
                      loading="lazy"
                      decoding="async"
                    />
                  </span>
                  <span className="zp-ecosystem-label">{node.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export default memo(ZayloPeEcosystem);
