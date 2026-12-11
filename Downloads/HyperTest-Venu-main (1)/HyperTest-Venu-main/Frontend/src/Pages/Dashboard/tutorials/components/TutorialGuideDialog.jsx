import { useLayoutEffect, useRef, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import AffiliateDialog from '../../components/AffiliateDialog';
import './TutorialGuideDialog.css';

export default function TutorialGuideDialog({ tutorial, onClose }) {
  const contentRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [scrollFocusable, setScrollFocusable] = useState(false);
  const hasVideo = Boolean(tutorial.videoUrl) && !videoFailed;

  useLayoutEffect(() => {
    const node = contentRef.current;
    if (!node) return undefined;
    node.scrollTop = 0;

    const syncScrollable = () => {
      setScrollFocusable(node.scrollHeight > node.clientHeight + 1);
    };
    syncScrollable();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(syncScrollable);
    observer.observe(node);
    return () => observer.disconnect();
  }, [tutorial.id, hasVideo]);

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

          <div
            className="tutorial-guide-content"
            ref={contentRef}
            tabIndex={scrollFocusable ? 0 : undefined}
            role={scrollFocusable ? 'region' : undefined}
            aria-label={scrollFocusable ? `${tutorial.title} guide steps` : undefined}
          >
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
            <button type="button" className="af-primary tutorial-guide-done" onClick={onClose}>
              Got it
            </button>
          </footer>
        </>
      )}
    </AffiliateDialog>
  );
}
