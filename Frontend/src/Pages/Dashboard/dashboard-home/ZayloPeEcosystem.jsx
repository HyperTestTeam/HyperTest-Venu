import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { Play, X } from 'lucide-react';
import {
  buildEcosystemPath,
  guidePairVisible,
  LAYOUT_TRANSITION_FALLBACK_MS,
  TOUR_TIMINGS,
} from './ecosystemLayout';
import BrandLogo from '../../../Components/BrandLogo/BrandLogo';
import SectionHeader from '../components/AffiliateSectionHeader';
import { authSession } from '../../../auth/session';
import { introductionUserId, onboardingPreferenceKey } from '../utils/onboarding';
import { affiliatePath } from '../DashboardCompat';
import backgroundUrl from '../../../assets/ecosystem/ecosystem-background.svg';
import storeArt from '../../../assets/ecosystem/ecosystem-store.svg';
import dealsArt from '../../../assets/ecosystem/ecosystem-deals.svg';
import shareArt from '../../../assets/ecosystem/ecosystem-share.svg';
import earningsArt from '../../../assets/ecosystem/ecosystem-earnings.svg';
import activityArt from '../../../assets/ecosystem/ecosystem-activity.svg';
import learningArt from '../../../assets/ecosystem/ecosystem-learning.svg';
import './ZayloPeEcosystem.css';

// Fallback paths mirror src/assets/ecosystem/ecosystem-connections.svg (viewBox 0 0 1000 360).
// At runtime, measurePaths() updates the SVG viewBox and path geometry to match rendered centers.
const ECOSYSTEM_NODES = Object.freeze([
  {
    id: 'store',
    label: 'Zaylo Store',
    category: 'Discover products',
    description: 'Discover products to promote and share with your audience.',
    action: 'Explore store',
    route: 'store',
    art: storeArt,
    positionClass: 'is-top-left',
    labelAbove: true,
    path: 'M500 180 Q220 180 220 60',
  },
  {
    id: 'deals',
    label: 'Flash Deals',
    category: 'Discover offers',
    description: 'Find exciting offers and deals to share.',
    action: 'View deals',
    route: 'flash-deals',
    art: dealsArt,
    positionClass: 'is-top-right',
    labelAbove: true,
    path: 'M500 180 Q780 180 780 60',
  },
  {
    id: 'share',
    label: 'Copy & Share',
    category: 'Share and earn',
    description: 'Copy your affiliate links and share them anywhere.',
    action: 'Explore products',
    route: 'store',
    art: shareArt,
    positionClass: 'is-mid-left',
    labelAbove: false,
    path: 'M500 180 Q100 180 100 180',
  },
  {
    id: 'earnings',
    label: 'My Earnings',
    category: 'Track earnings',
    description: 'View your earnings and wallet balance.',
    action: 'View earnings',
    route: 'earnings',
    art: earningsArt,
    positionClass: 'is-mid-right',
    labelAbove: false,
    path: 'M500 180 Q900 180 900 180',
  },
  {
    id: 'activity',
    label: 'My Activity',
    category: 'Track activity',
    description: 'Keep track of your affiliate link activity.',
    action: 'View activity',
    route: 'activity',
    art: activityArt,
    positionClass: 'is-bottom-left',
    labelAbove: false,
    path: 'M500 180 Q220 180 220 300',
  },
  {
    id: 'learning',
    label: 'Learning',
    category: 'Learn and grow',
    description: 'Build your affiliate marketing skills and grow with ZayloPe.',
    action: 'Start learning',
    route: 'learning',
    art: learningArt,
    positionClass: 'is-bottom-right',
    labelAbove: false,
    path: 'M500 180 Q780 180 780 300',
  },
]);

function isReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

function ZayloPeEcosystem() {
  const sectionId = useId();
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const svgRef = useRef(null);
  const workspaceRef = useRef(null);
  const guideRef = useRef(null);
  const panelRef = useRef(null);
  const hubRef = useRef(null);
  const hubGroupRef = useRef(null);
  const lightRef = useRef(null);
  const progressBarRef = useRef(null);
  const pathRefs = useRef({});
  const nodeRefs = useRef({});
  const runningRef = useRef(false);
  const pendingStartRef = useRef(false);
  const layoutReadyRef = useRef(false);
  const startWithGuideRef = useRef(false);
  const transitionCleanupRef = useRef(null);
  const measureFrameRef = useRef(0);
  const startFrameRef = useRef(0);
  const spotlightShownRef = useRef(false);
  const spotlightStartRef = useRef(false);
  const frameRef = useRef(0);
  const timeoutRefs = useRef(new Set());
  const runTokenRef = useRef(0);
  const indexRef = useRef(0);
  const activeIdRef = useRef('');
  const pauseReasonsRef = useRef({
    manual: false,
    hidden: false,
    outside: false,
    hover: false,
    focus: false,
    visibility: false,
  });

  const [spotlightVisible, setSpotlightVisible] = useState(false);
  const [spotlightExiting, setSpotlightExiting] = useState(false);
  const [spotlightEligible, setSpotlightEligible] = useState(false);
  const [spotlightPreferenceKey, setSpotlightPreferenceKey] = useState('');
  const [spotlightGeometry, setSpotlightGeometry] = useState({
    left: '50%',
    top: '50%',
    width: '190px',
    height: '98px',
    cutoutX: 0,
    cutoutY: 0,
    cutoutWidth: 190,
    cutoutHeight: 98,
    containerWidth: 1000,
    containerHeight: 340,
  });
  const [isRunning, setIsRunning] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);
  const [viewportPaused, setViewportPaused] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeId, setActiveId] = useState('');
  const [visitedIds, setVisitedIds] = useState([]);
  const [cardVisible, setCardVisible] = useState(false);
  const [layoutReady, setLayoutReady] = useState(false);
  const [placementMode, setPlacementMode] = useState('rail');
  const [ripple, setRipple] = useState('');
  const [completionVisible, setCompletionVisible] = useState(false);
  const [entered, setEntered] = useState(() => {
    if (typeof window === 'undefined') return true;
    if (isReducedMotion()) return true;
    return !('IntersectionObserver' in window);
  });

  const auth = useSyncExternalStore(authSession.subscribe, authSession.getSnapshot, authSession.getSnapshot);
  const hasGuide = isRunning || completionVisible;

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    let cancelled = false;
    const id = introductionUserId(auth.profile, auth.email || '');
    if (!id) {
      setSpotlightEligible(false);
      setSpotlightPreferenceKey('');
      return undefined;
    }
    Promise.resolve(onboardingPreferenceKey(id))
      .then((baseKey) => {
        if (cancelled) return;
        const key = `${baseKey}:ecosystem-guide:v1`;
        setSpotlightPreferenceKey(key);
        try {
          setSpotlightEligible(window.localStorage?.getItem(key) !== 'acknowledged');
        } catch {
          setSpotlightEligible(true);
        }
      })
      .catch(() => {
        if (!cancelled) setSpotlightEligible(true);
      });
    return () => { cancelled = true; };
  }, [auth.profile, auth.email]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setEntered(true);
          if (spotlightEligible && !spotlightShownRef.current) {
            spotlightShownRef.current = true;
            setSpotlightVisible(true);
            if (spotlightPreferenceKey) {
              try { window.localStorage?.setItem(spotlightPreferenceKey, 'acknowledged'); } catch { /* Optional preference. */ }
            }
          }
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -24px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [entered, spotlightEligible, spotlightPreferenceKey]);

  const measurePaths = useCallback(() => {
    const stage = stageRef.current;
    const svg = svgRef.current;
    const hub = hubRef.current;
    if (!stage || !svg || !hub) return false;
    const stageRect = stage.getBoundingClientRect();
    if (stageRect.width < 1 || stageRect.height < 1) return false;
    if (getComputedStyle(svg).display === 'none') return false;

    const width = Math.round(stageRect.width * 10) / 10;
    const height = Math.round(stageRect.height * 10) / 10;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const hubRect = hub.getBoundingClientRect();
    const hubCenter = {
      x: hubRect.left - stageRect.left + hubRect.width / 2,
      y: hubRect.top - stageRect.top + hubRect.height / 2,
    };

    for (const node of ECOSYSTEM_NODES) {
      const pathEl = pathRefs.current[node.id];
      const artEl = nodeRefs.current[node.id]?.querySelector('.zp-ecosystem-art');
      if (!pathEl || !artEl) continue;
      const artRect = artEl.getBoundingClientRect();
      const targetCenter = {
        x: artRect.left - stageRect.left + artRect.width / 2,
        y: artRect.top - stageRect.top + artRect.height / 2,
      };
      const nextD = buildEcosystemPath(hubCenter, targetCenter);
      if (nextD && pathEl.getAttribute('d') !== nextD) {
        pathEl.setAttribute('d', nextD);
      }
    }
    return true;
  }, []);

  const scheduleMeasurePaths = useCallback(() => {
    if (measureFrameRef.current) cancelAnimationFrame(measureFrameRef.current);
    measureFrameRef.current = requestAnimationFrame(() => {
      measureFrameRef.current = 0;
      measurePaths();
    });
  }, [measurePaths]);

  const clearTransitionWait = useCallback(() => {
    transitionCleanupRef.current?.();
    transitionCleanupRef.current = null;
  }, []);

  const clearAnimationWork = useCallback(() => {
    clearTransitionWait();
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    if (measureFrameRef.current) cancelAnimationFrame(measureFrameRef.current);
    measureFrameRef.current = 0;
    if (startFrameRef.current) cancelAnimationFrame(startFrameRef.current);
    startFrameRef.current = 0;
    timeoutRefs.current.forEach((id) => window.clearTimeout(id));
    timeoutRefs.current.clear();
    if (lightRef.current) lightRef.current.style.opacity = '0';
  }, [clearTransitionWait]);

  const schedule = useCallback((callback, delay) => {
    const token = runTokenRef.current;
    const id = window.setTimeout(() => {
      timeoutRefs.current.delete(id);
      if (runTokenRef.current === token) callback();
    }, delay);
    timeoutRefs.current.add(id);
    return id;
  }, []);

  const isTourPaused = useCallback(() => (
    pauseReasonsRef.current.manual
    || pauseReasonsRef.current.hidden
    || pauseReasonsRef.current.outside
    || pauseReasonsRef.current.hover
    || pauseReasonsRef.current.focus
    || pauseReasonsRef.current.visibility
  ), []);

  const stopExploration = useCallback(() => {
    pendingStartRef.current = false;
    layoutReadyRef.current = false;
    startWithGuideRef.current = false;
    setLayoutReady(false);
    pauseReasonsRef.current.visibility = false;
    pauseReasonsRef.current.manual = false;
    pauseReasonsRef.current.hover = false;
    pauseReasonsRef.current.focus = false;
    setViewportPaused(false);
    runningRef.current = false;
    runTokenRef.current += 1;
    clearAnimationWork();
    indexRef.current = 0;
    setCurrentIndex(0);
    setManualPaused(false);
    setIsRunning(false);
    setPhase('idle');
    setActiveId('');
    setVisitedIds([]);
    setCardVisible(false);
    setRipple('');
    setCompletionVisible(false);
    if (progressBarRef.current) progressBarRef.current.style.setProperty('--countdown', '100%');
  }, [clearAnimationWork]);

  const completeExploration = useCallback(() => {
    pendingStartRef.current = false;
    runningRef.current = false;
    clearAnimationWork();
    pauseReasonsRef.current.visibility = false;
    pauseReasonsRef.current.hover = false;
    pauseReasonsRef.current.focus = false;
    setViewportPaused(false);
    setPhase('completed');
    setActiveId('');
    setCardVisible(false);
    setVisitedIds(ECOSYSTEM_NODES.map((node) => node.id));
    setRipple('completion');
    setCompletionVisible(true);
    setIsRunning(false);
  }, [clearAnimationWork]);

  const animateLight = useCallback((node, reverse, onDone) => {
    const path = pathRefs.current[node.id];
    const light = lightRef.current;
    const svg = svgRef.current;
    if (!path || !light || !svg || getComputedStyle(svg).display === 'none') {
      onDone();
      return;
    }

    let length;
    try {
      length = path.getTotalLength();
    } catch {
      onDone();
      return;
    }
    if (!Number.isFinite(length) || length <= 0) {
      onDone();
      return;
    }

    if (isReducedMotion()) {
      const point = reverse ? path.getPointAtLength(0) : path.getPointAtLength(length);
      light.setAttribute('transform', `translate(${point.x} ${point.y})`);
      light.style.opacity = '0';
      onDone();
      return;
    }

    const token = runTokenRef.current;
    const duration = reverse ? TOUR_TIMINGS.returning : TOUR_TIMINGS.outbound;
    let elapsed = 0;
    let lastTime = performance.now();
    const startPoint = reverse ? path.getPointAtLength(length) : path.getPointAtLength(0);
    light.setAttribute('transform', `translate(${startPoint.x} ${startPoint.y})`);
    light.style.opacity = '1';

    const tick = (now) => {
      if (runTokenRef.current !== token) return;
      const delta = Math.min(32, Math.max(0, now - lastTime));
      lastTime = now;
      if (!isTourPaused()) {
        elapsed += delta;
      }
      const currentPath = pathRefs.current[node.id];
      let currentLength = length;
      if (currentPath) {
        try {
          const measured = currentPath.getTotalLength();
          if (Number.isFinite(measured) && measured > 0) currentLength = measured;
        } catch {
          /* Keep previous length if SVG is briefly unmeasured. */
        }
      }
      const rawProgress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - rawProgress, 3);
      const distance = reverse ? (1 - eased) * currentLength : eased * currentLength;
      const point = (currentPath || path).getPointAtLength(distance);
      light.setAttribute('transform', `translate(${point.x} ${point.y})`);
      if (rawProgress >= 1) {
        frameRef.current = 0;
        light.style.opacity = '0';
        onDone();
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  }, [isTourPaused]);

  const runFeature = useCallback(function runFeatureCallback(index, options = {}) {
    const node = ECOSYSTEM_NODES[index];
    if (!node) return;
    const token = runTokenRef.current;
    indexRef.current = index;
    setCurrentIndex(index);
    pauseReasonsRef.current.hover = false;
    pauseReasonsRef.current.focus = false;
    setActiveId(node.id);
    if (progressBarRef.current) progressBarRef.current.style.setProperty('--countdown', '100%');

    const startReading = () => {
      setPhase('description');
      setCardVisible(true);
      if (progressBarRef.current) progressBarRef.current.style.setProperty('--countdown', '100%');
      let remaining = TOUR_TIMINGS.reading;
      let lastTime = performance.now();

      const countdownTick = (now) => {
        if (runTokenRef.current !== token) return;
        const delta = Math.min(32, Math.max(0, now - lastTime));
        lastTime = now;
        if (!isTourPaused()) remaining -= delta;
        const percent = Math.max(0, (remaining / TOUR_TIMINGS.reading) * 100);
        if (progressBarRef.current) progressBarRef.current.style.setProperty('--countdown', `${percent}%`);
        if (remaining <= 0) {
          frameRef.current = 0;
          setCardVisible(false);
          schedule(() => {
            setPhase('returning');
            setVisitedIds((current) => (current.includes(node.id) ? current : [...current, node.id]));
            measurePaths();
            animateLight(node, true, () => {
              schedule(() => {
                setRipple(`return-${node.id}`);
                schedule(() => {
                  if (index >= ECOSYSTEM_NODES.length - 1) {
                    completeExploration();
                  } else {
                    runFeatureCallback(index + 1);
                  }
                }, TOUR_TIMINGS.between);
              }, TOUR_TIMINGS.returnRest);
            });
          }, TOUR_TIMINGS.exit);
          return;
        }
        frameRef.current = requestAnimationFrame(countdownTick);
      };
      frameRef.current = requestAnimationFrame(countdownTick);
    };

    if (options.immediate) {
      measurePaths();
      setRipple(`arrival-${node.id}`);
      startReading();
      return;
    }

    setPhase('activation');
    setCardVisible(false);
    setRipple(`center-${node.id}`);

    schedule(() => {
      measurePaths();
      setPhase('outbound');
      animateLight(node, false, () => {
        schedule(() => {
          setPhase('arrival');
          setRipple(`arrival-${node.id}`);
          schedule(startReading, TOUR_TIMINGS.arrival);
        }, TOUR_TIMINGS.settle);
      });
    }, TOUR_TIMINGS.activation);
  }, [animateLight, completeExploration, isTourPaused, measurePaths, schedule]);

  const startExploration = useCallback(() => {
    if (runningRef.current) return;
    clearAnimationWork();
    runningRef.current = true;
    pendingStartRef.current = true;
    startWithGuideRef.current = Boolean(workspaceRef.current?.classList.contains('has-guide'));
    layoutReadyRef.current = false;
    setLayoutReady(false);
    spotlightStartRef.current = false;
    runTokenRef.current += 1;
    pauseReasonsRef.current.manual = false;
    pauseReasonsRef.current.hover = false;
    pauseReasonsRef.current.focus = false;
    pauseReasonsRef.current.visibility = false;
    setManualPaused(false);
    setViewportPaused(false);
    setVisitedIds([]);
    setCompletionVisible(false);
    setCardVisible(false);
    setCurrentIndex(0);
    setActiveId(ECOSYSTEM_NODES[0].id);
    setPhase('layout');
    setIsRunning(true);
    if (progressBarRef.current) progressBarRef.current.style.setProperty('--countdown', '100%');
  }, [clearAnimationWork]);

  // Wait for the state-dependent layout transition and fresh SVG measurements before firing the travelling light.
  useEffect(() => {
    if (!isRunning || !pendingStartRef.current) return undefined;
    const workspace = workspaceRef.current;
    const token = runTokenRef.current;
    let settled = false;

    const finalize = () => {
      if (settled || !pendingStartRef.current || runTokenRef.current !== token) return;
      settled = true;
      clearTransitionWait();
      if (startFrameRef.current) cancelAnimationFrame(startFrameRef.current);
      startFrameRef.current = requestAnimationFrame(() => {
        startFrameRef.current = 0;
        if (!pendingStartRef.current || runTokenRef.current !== token) return;
        measurePaths();
        pendingStartRef.current = false;
        layoutReadyRef.current = true;
        setLayoutReady(true);
        runFeature(indexRef.current);
      });
    };

    const mode = workspace ? getComputedStyle(workspace).getPropertyValue('--eco-guide-mode').trim() : 'rail';
    const shouldWaitForTransition = Boolean(
      workspace
      && !startWithGuideRef.current
      && mode !== 'docked'
      && !isReducedMotion(),
    );

    if (!shouldWaitForTransition) {
      finalize();
      return () => { clearTransitionWait(); };
    }

    const onTransitionEnd = (event) => {
      if (event.target === workspace && event.propertyName === 'grid-template-columns') {
        finalize();
      }
    };
    const fallbackTimer = window.setTimeout(() => {
      timeoutRefs.current.delete(fallbackTimer);
      finalize();
    }, LAYOUT_TRANSITION_FALLBACK_MS);
    timeoutRefs.current.add(fallbackTimer);

    workspace.addEventListener('transitionend', onTransitionEnd);
    const cleanup = () => {
      workspace.removeEventListener('transitionend', onTransitionEnd);
      if (timeoutRefs.current.has(fallbackTimer)) {
        window.clearTimeout(fallbackTimer);
        timeoutRefs.current.delete(fallbackTimer);
      }
    };
    transitionCleanupRef.current = cleanup;
    return cleanup;
  }, [clearTransitionWait, isRunning, measurePaths, runFeature]);

  const acknowledgeSpotlight = useCallback(() => {
    if (!spotlightPreferenceKey) return;
    try { window.localStorage?.setItem(spotlightPreferenceKey, 'acknowledged'); } catch { /* Optional preference. */ }
  }, [spotlightPreferenceKey]);

  const dismissSpotlight = useCallback(() => {
    acknowledgeSpotlight();
    setSpotlightVisible(false);
    setSpotlightExiting(true);
    schedule(() => {
      setSpotlightExiting(false);
    }, 220);
  }, [acknowledgeSpotlight, schedule]);

  const startFromSpotlight = useCallback(() => {
    if (spotlightStartRef.current) return;
    spotlightStartRef.current = true;
    acknowledgeSpotlight();
    setSpotlightVisible(false);
    setSpotlightExiting(true);
    startExploration();
    schedule(() => {
      setSpotlightExiting(false);
    }, 220);
  }, [acknowledgeSpotlight, schedule, startExploration]);

  const toggleExploration = useCallback(() => {
    if (isRunning) {
      stopExploration();
    } else {
      startExploration();
    }
  }, [isRunning, startExploration, stopExploration]);

  const togglePause = useCallback(() => {
    setManualPaused((current) => {
      const next = !current;
      pauseReasonsRef.current.manual = next;
      return next;
    });
  }, []);

  const nextFeature = useCallback(() => {
    if (!isRunning) return;
    clearAnimationWork();
    const current = ECOSYSTEM_NODES[indexRef.current];
    setVisitedIds((existing) => (current && !existing.includes(current.id) ? [...existing, current.id] : existing));
    setCardVisible(false);
    setRipple('');
    if (pendingStartRef.current) {
      pendingStartRef.current = false;
      layoutReadyRef.current = true;
      setLayoutReady(true);
      measurePaths();
    }
    if (indexRef.current >= ECOSYSTEM_NODES.length - 1) {
      completeExploration();
    } else {
      runFeature(indexRef.current + 1, { immediate: pauseReasonsRef.current.manual || pauseReasonsRef.current.visibility });
    }
  }, [clearAnimationWork, completeExploration, isRunning, measurePaths, runFeature]);

  useEffect(() => {
    const handleVisibility = () => {
      pauseReasonsRef.current.hidden = document.hidden;
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        pauseReasonsRef.current.outside = !entry.isIntersecting;
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keep SVG connecting paths locked to rendered hub and node centers on mount, resize, font load, and layout transitions.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const workspace = workspaceRef.current;
    const hub = hubRef.current;
    if (!stage || !workspace || !hub) return undefined;
    measurePaths();
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(scheduleMeasurePaths)
      : null;
    observer?.observe(workspace);
    observer?.observe(stage);
    observer?.observe(hub);
    stage.querySelectorAll('.zp-ecosystem-art').forEach((el) => observer?.observe(el));
    window.addEventListener('resize', scheduleMeasurePaths);
    document.fonts?.ready.then(scheduleMeasurePaths);
    document.fonts?.addEventListener('loadingdone', scheduleMeasurePaths);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', scheduleMeasurePaths);
      document.fonts?.removeEventListener('loadingdone', scheduleMeasurePaths);
    };
  }, [hasGuide, measurePaths, scheduleMeasurePaths]);

  useLayoutEffect(() => {
    if (!spotlightVisible && !spotlightExiting) return undefined;
    const stage = stageRef.current;
    const hub = hubRef.current;
    const ecosystem = sectionRef.current;
    if (!stage || !hub || !ecosystem) return undefined;
    const calculate = () => {
      const stageRect = stage.getBoundingClientRect();
      const hubRect = hub.getBoundingClientRect();
      const ecosystemRect = ecosystem.getBoundingClientRect();
      const left = hubRect.left - stageRect.left;
      const top = hubRect.top - stageRect.top;
      const spacing = 6;
      setSpotlightGeometry({
        left: `${left + hubRect.width / 2}px`,
        top: `${top + hubRect.height / 2}px`,
        width: `${hubRect.width + spacing * 2}px`,
        height: `${hubRect.height + spacing * 2}px`,
        cutoutX: hubRect.left - ecosystemRect.left - spacing,
        cutoutY: hubRect.top - ecosystemRect.top - spacing,
        cutoutWidth: hubRect.width + spacing * 2,
        cutoutHeight: hubRect.height + spacing * 2,
        containerWidth: ecosystemRect.width,
        containerHeight: ecosystemRect.height,
      });
    };
    calculate();
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(calculate)
      : null;
    observer?.observe(ecosystem);
    observer?.observe(stage);
    observer?.observe(hub);
    window.addEventListener('resize', calculate);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', calculate);
    };
  }, [spotlightExiting, spotlightVisible]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && spotlightVisible) dismissSpotlight();
      else if (event.key === 'Escape' && (isRunning || completionVisible)) stopExploration();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [completionVisible, dismissSpotlight, isRunning, spotlightVisible, stopExploration]);

  useEffect(() => () => {
    runTokenRef.current += 1;
    clearAnimationWork();
  }, [clearAnimationWork]);

  // Monitor whether both the active feature illustration and the guide panel are cleanly visible inside the viewport.
  useLayoutEffect(() => {
    if (!isRunning || !layoutReady) {
      pauseReasonsRef.current.visibility = false;
      setViewportPaused(false);
      return undefined;
    }
    const workspace = workspaceRef.current;
    const panel = panelRef.current;
    const section = sectionRef.current;
    if (!workspace || !panel || !section) return undefined;

    const calculateVisibility = () => {
      const mode = getComputedStyle(workspace).getPropertyValue('--eco-guide-mode').trim() || 'rail';
      setPlacementMode((previous) => (previous === mode ? previous : mode));
      const activeArt = nodeRefs.current[activeIdRef.current]?.querySelector('.zp-ecosystem-art');
      if (!activeArt) return;
      const header = document.querySelector('.af-header')?.getBoundingClientRect();
      const viewport = window.visualViewport;
      const sectionRect = section.getBoundingClientRect();
      const visible = {
        left: Math.max(0, sectionRect.left - 2),
        right: Math.min(viewport?.width || window.innerWidth, sectionRect.right + 2),
        top: Math.max((viewport?.offsetTop || 0) + 4, header && header.bottom > 0 ? header.bottom + 4 : 4),
        bottom: (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight) - 4,
      };
      const floating = [...document.querySelectorAll('.back-to-top, .zp-back-to-top, button[aria-label="Back to top"], [data-floating-action]')]
        .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && el.dataset.visible !== 'false')
        .map((el) => el.getBoundingClientRect());
      const pairVisible = guidePairVisible(
        panel.getBoundingClientRect(),
        activeArt.getBoundingClientRect(),
        visible,
        floating,
      );
      pauseReasonsRef.current.visibility = !pairVisible;
      setViewportPaused((previous) => (previous === !pairVisible ? previous : !pairVisible));
    };

    calculateVisibility();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(calculateVisibility) : null;
    observer?.observe(workspace);
    observer?.observe(panel);
    window.addEventListener('resize', calculateVisibility);
    window.addEventListener('scroll', calculateVisibility, { capture: true, passive: true });
    window.visualViewport?.addEventListener('resize', calculateVisibility);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', calculateVisibility);
      window.removeEventListener('scroll', calculateVisibility, true);
      window.visualViewport?.removeEventListener('resize', calculateVisibility);
    };
  }, [activeId, isRunning, layoutReady]);

  const activeNode = ECOSYSTEM_NODES.find((item) => item.id === activeId) || ECOSYSTEM_NODES[currentIndex] || ECOSYSTEM_NODES[0];
  const stepNumber = currentIndex + 1;
  const pausedByUserOrViewport = manualPaused || viewportPaused;
  const cardReady = Boolean(cardVisible && activeId && layoutReady);

  return (
    <section className="af-section zp-ecosystem-section" aria-label="Explore ZayloPe" id={sectionId}>
      <SectionHeader title="Explore ZayloPe" />

      <div
        ref={sectionRef}
        className={`zp-ecosystem${entered ? ' is-entered' : ''}${activeId ? ' has-active' : ''}${hasGuide ? ' has-guide' : ''}${spotlightVisible ? ' is-spotlight' : ''}${spotlightExiting ? ' is-spotlight-exiting' : ''}`}
      >
        {(spotlightVisible || spotlightExiting) && (
          <>
            <svg
              className="zp-ecosystem-spotlight-mask"
              viewBox={`0 0 ${spotlightGeometry.containerWidth} ${spotlightGeometry.containerHeight}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              <mask
                id={`${sectionId.replace(/:/g, '')}-ecosystem-mask`}
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width={spotlightGeometry.containerWidth}
                height={spotlightGeometry.containerHeight}
              >
                <rect width="100%" height="100%" fill="#ffffff" />
                <rect
                  x={spotlightGeometry.cutoutX ?? 0}
                  y={spotlightGeometry.cutoutY ?? 0}
                  width={spotlightGeometry.cutoutWidth ?? 190}
                  height={spotlightGeometry.cutoutHeight ?? 98}
                  rx="18"
                  fill="#000000"
                />
              </mask>
              <rect
                width="100%"
                height="100%"
                fill="#0f231b"
                fillOpacity="0.38"
                mask={`url(#${sectionId.replace(/:/g, '')}-ecosystem-mask)`}
              />
            </svg>
            <div className="zp-ecosystem-spotlight-dismiss">
              <button type="button" onClick={dismissSpotlight} aria-label="Dismiss ZayloPe exploration guide">
                <span aria-hidden="true">Skip guide</span>
              </button>
            </div>
          </>
        )}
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

        <p className="zp-ecosystem-subtitle">Discover products. Share links. Earn commission.</p>

        <div ref={workspaceRef} className={`zp-ecosystem-workspace${hasGuide ? ' has-guide' : ''}`}>
          <div
            ref={stageRef}
            className="zp-ecosystem-stage"
            style={{
              '--spotlight-left': spotlightGeometry.left,
              '--spotlight-top': spotlightGeometry.top,
              '--spotlight-width': spotlightGeometry.width,
              '--spotlight-height': spotlightGeometry.height,
            }}
          >
            <svg
              ref={svgRef}
              className="zp-ecosystem-links"
              viewBox="0 0 1000 360"
              aria-hidden="true"
              focusable="false"
            >
              {ECOSYSTEM_NODES.map((node, index) => (
                <path
                  key={node.id}
                  ref={(element) => { if (element) pathRefs.current[node.id] = element; }}
                  d={node.path}
                  pathLength="1"
                  vectorEffect="non-scaling-stroke"
                  data-node={node.id}
                  className={[
                    activeId === node.id ? 'is-active' : '',
                    activeId && activeId !== node.id ? 'is-dimmed' : '',
                    visitedIds.includes(node.id) ? 'is-explored' : '',
                  ].filter(Boolean).join(' ')}
                  style={{ '--eco-delay': `${index * 45}ms` }}
                />
              ))}
              <g ref={lightRef} className="zp-ecosystem-light" aria-hidden="true" style={{ opacity: 0 }}>
                <circle r="10" className="zp-ecosystem-light-halo" />
                <circle r="4" className="zp-ecosystem-light-dot" />
              </g>
            </svg>

            <div
              ref={hubGroupRef}
              className={`zp-ecosystem-hub-group${spotlightVisible ? ' is-spotlight-group' : ''}${!hasGuide ? ' has-instruction' : ''}`}
            >
              <button
                ref={hubRef}
                type="button"
                className={`zp-ecosystem-hub${ripple.startsWith('center') || ripple.startsWith('return') ? ' is-charging' : ''}${spotlightVisible ? ' is-spotlight-hub' : ''}`}
                aria-label={spotlightVisible ? 'Start ZayloPe guided exploration' : isRunning ? 'Stop ZayloPe guided exploration' : 'Start ZayloPe guided exploration'}
                aria-pressed={isRunning}
                aria-describedby={spotlightVisible ? `${sectionId}-spotlight-instruction` : undefined}
                onClick={spotlightVisible ? startFromSpotlight : toggleExploration}
              >
                <BrandLogo linked={false} width={144} />
                {spotlightVisible && (
                  <>
                    <span className="zp-ecosystem-attention-ripple zp-ecosystem-attention-ripple-one" aria-hidden="true" />
                    <span className="zp-ecosystem-attention-ripple zp-ecosystem-attention-ripple-two" aria-hidden="true" />
                  </>
                )}
                {(ripple.startsWith('center') || ripple.startsWith('completion') || ripple.startsWith('return')) && (
                  <span key={ripple} className="zp-ripple zp-ripple-center" aria-hidden="true" />
                )}
              </button>

              {(spotlightVisible || spotlightExiting) && (
                <div className="zp-ecosystem-spotlight-instruction" id={`${sectionId}-spotlight-instruction`}>
                  <span className="zp-ecosystem-spotlight-arrow" aria-hidden="true">↑</span>
                  <strong>Start exploring</strong>
                  <span>Discover how ZayloPe works</span>
                  <small>Quick tour · 6 features</small>
                </div>
              )}

              {!spotlightVisible && !spotlightExiting && !hasGuide && (
                <div className="zp-ecosystem-hub-affordance">
                  <button type="button" className="zp-ecosystem-start" onClick={toggleExploration}>
                    <Play size={15} aria-hidden="true" />
                    Start exploring
                  </button>
                  <small>Quick tour · 6 features</small>
                </div>
              )}
            </div>

            <ul className="zp-ecosystem-nodes">
              {ECOSYSTEM_NODES.map((node, index) => (
                <li
                  key={node.id}
                  ref={(element) => { if (element) nodeRefs.current[node.id] = element; }}
                  className={[
                    'zp-ecosystem-node',
                    node.positionClass,
                    node.labelAbove ? 'has-label-above' : '',
                    activeId === node.id ? 'is-feature-active' : '',
                    visitedIds.includes(node.id) ? 'is-feature-visited' : '',
                    ripple === `arrival-${node.id}` ? 'is-arriving' : '',
                  ].filter(Boolean).join(' ')}
                  style={{ '--eco-delay': `${index * 50}ms` }}
                >
                  <Link
                    to={affiliatePath(node.route)}
                    className="zp-ecosystem-link"
                    aria-label={`${node.label} — ${node.description}`}
                    aria-disabled={spotlightVisible ? 'true' : undefined}
                    tabIndex={spotlightVisible ? -1 : undefined}
                    onClick={(event) => {
                      if (spotlightVisible) {
                        event.preventDefault();
                        return;
                      }
                      stopExploration();
                    }}
                    onMouseEnter={() => { if (!isRunning && !spotlightVisible) setActiveId(node.id); }}
                    onMouseLeave={() => setActiveId((current) => (!isRunning && !spotlightVisible && current === node.id ? '' : current))}
                    onFocus={() => { if (!isRunning && !spotlightVisible) setActiveId(node.id); }}
                    onBlur={() => setActiveId((current) => (!isRunning && !spotlightVisible && current === node.id ? '' : current))}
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
                    {visitedIds.includes(node.id) && (
                      <span className="zp-ecosystem-check" aria-label="Explored">✓</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div
            ref={guideRef}
            className={`zp-ecosystem-bottom${hasGuide ? ' is-open' : ''}`}
            aria-hidden={!hasGuide}
          >
            {hasGuide && (
              <div className="zp-ecosystem-bottom-inner">
                {isRunning && (
                  <aside
                    ref={panelRef}
                    className={`zp-ecosystem-card is-${placementMode}${pausedByUserOrViewport ? ' is-paused' : ''}`}
                    data-placement={placementMode}
                    data-phase={phase}
                    data-ready={String(cardReady)}
                    data-viewport-paused={String(viewportPaused)}
                    aria-live="polite"
                    onMouseEnter={() => { pauseReasonsRef.current.hover = true; }}
                    onMouseLeave={() => { pauseReasonsRef.current.hover = false; }}
                    onFocusCapture={() => { pauseReasonsRef.current.focus = true; }}
                    onBlurCapture={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) pauseReasonsRef.current.focus = false;
                    }}
                  >
                    <div className="zp-ecosystem-panel-head">
                      <span className="zp-ecosystem-guide-art-wrap" aria-hidden="true">
                        <img className="zp-ecosystem-guide-art" src={activeNode.art} alt="" width={36} height={36} />
                      </span>
                      <div className="zp-ecosystem-card-head">
                        <span>{pausedByUserOrViewport ? 'Paused' : activeNode.category}</span>
                        <strong>{String(stepNumber).padStart(2, '0')}/06</strong>
                      </div>
                    </div>

                    <div key={activeNode.id} className="zp-ecosystem-panel-body">
                      <h3>{activeNode.label}</h3>
                      <p>{activeNode.description}</p>
                      <Link className="zp-ecosystem-card-action" to={affiliatePath(activeNode.route)} onClick={stopExploration}>
                        {activeNode.action}
                        <span aria-hidden="true">→</span>
                      </Link>
                    </div>

                    <div className="zp-ecosystem-panel-footer">
                      <span ref={progressBarRef} className="zp-ecosystem-card-progress" aria-hidden="true">
                        <span />
                      </span>
                      <div className="zp-ecosystem-progress-row">
                        <span className="zp-ecosystem-controls-label">Exploring ZayloPe · Step {stepNumber} of 6</span>
                        <span className="zp-ecosystem-progress" aria-label={`Step ${stepNumber} of 6`}>
                          {ECOSYSTEM_NODES.map((node, index) => (
                            <span
                              key={node.id}
                              className={visitedIds.includes(node.id) ? 'is-visited' : index === currentIndex ? 'is-current' : ''}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                      </div>
                      {viewportPaused && (
                        <span className="af-sr" role="status">
                          Exploration paused. Scroll until the active illustration and guide are both visible.
                        </span>
                      )}
                      <div className="zp-ecosystem-controls" role="group" aria-label="Exploration controls">
                        <button type="button" onClick={togglePause}>{manualPaused ? 'Resume' : 'Pause'}</button>
                        <button type="button" onClick={nextFeature}>Next</button>
                        <button type="button" onClick={stopExploration}>Stop</button>
                      </div>
                    </div>
                  </aside>
                )}

                {completionVisible && (
                  <aside ref={panelRef} className="zp-ecosystem-completion" aria-live="polite">
                    <div className="zp-ecosystem-completion-copy">
                      <strong>You're ready to explore!</strong>
                      <p>All 6 features explored successfully.</p>
                    </div>
                    <div className="zp-ecosystem-progress" aria-label="6 of 6 features explored">
                      {ECOSYSTEM_NODES.map((node) => (
                        <span key={node.id} className="is-visited" aria-hidden="true" />
                      ))}
                    </div>
                    <div className="zp-ecosystem-completion-actions">
                      <Link className="is-primary" to={affiliatePath('store')} onClick={stopExploration}>
                        Explore Zaylo Store
                      </Link>
                      <button type="button" onClick={startExploration} aria-label="Replay exploration">
                        Replay tour
                      </button>
                      <button type="button" onClick={stopExploration} aria-label="Dismiss completion message">
                        <X size={18} aria-hidden="true" />
                      </button>
                    </div>
                  </aside>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default memo(ZayloPeEcosystem);
