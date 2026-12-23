import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import JourneyArtwork from '../About/JourneyArtwork';
import JoinZayloPeLabel from '../../Components/JoinZayloPeLabel';
import Icon from './HowIcon';
import { howSteps as steps } from './howSteps';

export default function HowProcess() {
  const [active, setActive] = useState(0);
  const tabRefs = useRef([]);
  const currentStep = steps[active];
  const progress = ((active + 1) / steps.length) * 100;

  function moveToStep(index, focusTab = false) {
    const next = Math.max(0, Math.min(steps.length - 1, index));
    setActive(next);
    if (focusTab) tabRefs.current[next]?.focus({ preventScroll: true });
  }

  function handleTabKeyDown(event, index) {
    const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (event.key in direction) {
      event.preventDefault();
      moveToStep(index + direction[event.key], true);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      moveToStep(event.key === 'Home' ? 0 : steps.length - 1, true);
    }
  }

  return <>
    <section className="how-process" aria-labelledby="how-process-title">
      <div className="public-container">
        <h2 className="how-process-title" id="how-process-title">How ZayloPe Works</h2>

        <div className="how-stepper">
          <div className="how-step-tabs" role="tablist" aria-label="How ZayloPe works">
            {steps.map(({ title }, index) => <button
              key={title}
              ref={element => { tabRefs.current[index] = element; }}
              type="button"
              id={`how-step-tab-${index + 1}`}
              className="how-step-tab"
              data-state={index === active ? 'active' : index < active ? 'completed' : 'inactive'}
              role="tab"
              aria-label={`Step ${index + 1}: ${title}`}
              aria-selected={index === active}
              aria-controls="how-step-panel"
              tabIndex={index === active ? 0 : -1}
              onClick={() => moveToStep(index)}
              onKeyDown={event => handleTabKeyDown(event, index)}
            >
              <span className="how-number" aria-hidden="true">0{index + 1}</span>
              <span className="how-tab-title">{title}</span>
            </button>)}
          </div>

          <div className="how-stepper-status">
            <span className="how-step-active-name" aria-live="polite">
              <span className="how-number" aria-hidden="true">0{active + 1}</span>
              {currentStep.title}
            </span>
            <span className="how-step-count">Step {active + 1} of {steps.length}</span>
          </div>
          <div
            className="how-progress"
            role="progressbar"
            aria-label="Journey progress"
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-valuenow={active + 1}
            aria-valuetext={`Step ${active + 1} of ${steps.length}`}
          >
            <span className="how-progress-value" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div
          className="how-step-panel"
          id="how-step-panel"
          role="tabpanel"
          aria-labelledby={`how-step-tab-${active + 1}`}
          tabIndex={0}
        >
          <div className="how-step-panel-content" key={active}>
            <div className="how-illustration" aria-hidden="true">
              <JourneyArtwork kind={currentStep.kind} />
            </div>
            <div className="how-step-copy">
              <div className="how-step-copy-main">
                <h3>{currentStep.title}</h3>
                <p>{currentStep.copy}</p>
                {active === 0 && <Link className="how-membership-link" to={'/membership'}>
                  Explore Membership <Icon name="arrow" />
                </Link>}
              </div>
              <div className="how-controls" role="group" aria-label="Step navigation">
                <button
                  type="button"
                  className="how-step-button how-previous"
                  disabled={active === 0}
                  onClick={() => moveToStep(active - 1)}
                >
                  Previous Step
                </button>
                {active === steps.length - 1
                  ? <Link className="how-step-button how-next join-zaylope-action" to={'/register'}>
                    <JoinZayloPeLabel />
                  </Link>
                  : <button
                    type="button"
                    className="how-step-button how-next"
                    onClick={() => moveToStep(active + 1)}
                  >
                    Next Step <Icon name="arrow" />
                  </button>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </>;
}
