import { useLayoutEffect, useRef, useState } from 'react';
import { Clock, Lightbulb } from 'lucide-react';
import AffiliateDialog from '../../components/AffiliateDialog';
import './TutorialGuideDialog.css';

export default function TutorialGuideDialog({ tutorial, onClose }) {
  const contentRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const hasVideo = Boolean(tutorial.videoUrl) && !videoFailed;

  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
    const dialog = contentRef.current?.closest('dialog');
    if (!dialog) return undefined;

    const keepFocusInDialog = (event) => {
      if (event.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      )].filter(element => element.getClientRects().length > 0);
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!focusable.includes(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', keepFocusInDialog);
    return () => document.removeEventListener('keydown', keepFocusInDialog);
  }, [tutorial.id]);

  return (
    <AffiliateDialog
      title={tutorial.title}
      onClose={onClose}
      className="tutorial-guide-dialog"
      hideTitle
    >
      {(titleId) => (
        <>
          <header className="tutorial-guide-header">
            <span className="tutorial-guide-kicker">ZayloPe Quick Guide</span>
            <h2 id={titleId}>{tutorial.title}</h2>
            <p>{tutorial.intro}</p>
          </header>

          <div className="tutorial-guide-content" ref={contentRef}>
            {hasVideo && (
              <div className="tutorial-guide-video">
                <video
                  controls
                  preload="none"
                  poster={tutorial.videoPoster || undefined}
                  onError={() => setVideoFailed(true)}
                >
                  <source src={tutorial.videoUrl} />
                  {tutorial.captions?.src && (
                    <track
                      kind="captions"
                      src={tutorial.captions.src}
                      srcLang={tutorial.captions.language || 'en'}
                      label={tutorial.captions.label || 'English captions'}
                      default
                    />
                  )}
                  Your browser does not support embedded videos.
                </video>
              </div>
            )}
            {hasVideo && tutorial.videoDuration && (
              <p className="tutorial-guide-video-duration">Video · {tutorial.videoDuration}</p>
            )}
            {tutorial.videoUrl && videoFailed && (
              <p className="tutorial-guide-video-error" role="status">
                The video could not be loaded. You can still use the guide below.
              </p>
            )}

            <ol className="tutorial-guide-steps">
              {tutorial.steps.map(({ title, text, icon: StepIcon }, index) => (
                <li className="tutorial-guide-step" key={`${tutorial.id}-${title}`}>
                  <span className="tutorial-guide-step-icon" aria-hidden="true">
                    <StepIcon size={21} strokeWidth={1.8} />
                  </span>
                  <div>
                    <span className="tutorial-guide-step-number">{String(index + 1).padStart(2, '0')}</span>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ol>

            <aside className="tutorial-guide-tip">
              <Lightbulb size={19} aria-hidden="true" />
              <div>
                <strong>Quick tip</strong>
                <p>{tutorial.tip}</p>
              </div>
            </aside>
          </div>

          <footer className="tutorial-guide-footer">
            {!tutorial.videoUrl && (
              <span className="tutorial-guide-coming-soon">
                <Clock size={15} aria-hidden="true" /> Video tutorial coming soon
              </span>
            )}
            <button type="button" className="af-primary tutorial-guide-done" onClick={onClose}>
              Got it
            </button>
          </footer>
        </>
      )}
    </AffiliateDialog>
  );
}
