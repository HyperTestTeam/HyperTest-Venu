import { Suspense, lazy, useRef, useState } from 'react';
import TutorialCard from './TutorialCard';
import { tutorialGuides } from '../tutorialGuideData';

const TutorialGuideDialog = lazy(() => import('./TutorialGuideDialog'));

export default function TutorialCarousel({ layout = 'carousel' }) {
  const trackRef = useRef(null);
  const pointerRef = useRef(null);

  const [activeTutorial, setActiveTutorial] = useState(null);

  const handlePointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('button, a')) return;
    const el = trackRef.current;
    if (!el) return;
    pointerRef.current = { x: e.clientX, scrollLeft: el.scrollLeft, id: e.pointerId };
    el.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!pointerRef.current || pointerRef.current.id !== e.pointerId) return;
    const el = trackRef.current;
    if (!el) return;
    const dx = e.clientX - pointerRef.current.x;
    el.scrollLeft = pointerRef.current.scrollLeft - dx;
  };

  const handlePointerUp = (e) => {
    if (!pointerRef.current || pointerRef.current.id !== e.pointerId) return;
    const el = trackRef.current;
    if (el?.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    pointerRef.current = null;
  };

  const openTutorial = (tutorial) => {
    setActiveTutorial(tutorial);
  };

  return (
    <section
      className={`af-tutorial-carousel-section${layout === 'grid' ? ' lc-guide-section' : ''}`}
      role="region"
      aria-roledescription={layout === 'carousel' ? 'carousel' : undefined}
      aria-label="ZayloPe learning guides"
    >
      <div className="af-tutorial-carousel-header">
        <h2>Learn how to earn</h2>
      </div>

      <div
        className={layout === 'grid' ? 'lc-tutorial-grid' : 'af-tutorial-track'}
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {tutorialGuides.map(tutorial => <TutorialCard key={tutorial.id} tutorial={tutorial} onSelect={openTutorial} />)}
      </div>

      {activeTutorial && (
        <Suspense fallback={null}>
          <TutorialGuideDialog
            tutorial={activeTutorial}
            onClose={() => setActiveTutorial(null)}
          />
        </Suspense>
      )}
    </section>
  );
}
