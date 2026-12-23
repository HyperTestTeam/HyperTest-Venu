import { useId } from 'react';
import { Link } from 'react-router-dom';
import { Coins, ShoppingBag } from 'lucide-react';
import CtaDecorativeWaves from './CtaDecorativeWaves';
import JoinZayloPeLabel from './JoinZayloPeLabel';
import './FinalRegistrationCta.css';

const DISCLOSURE = 'Review membership terms before joining. Eligibility and programme conditions apply.';

export default function FinalRegistrationCta({ sectionId, titleId, additionalDisclosure }) {
  const instanceId = useId().replace(/:/g, '');
  const headingId = titleId || `zp-registration-cta-title-${instanceId}`;

  return (
    <section
      className="zp-registration-cta"
      id={sectionId}
      aria-labelledby={headingId}
      data-reveal
      data-about-reveal
    >
      <div className="zp-registration-cta-shell">
        <div className="zp-registration-cta-reveal">
          <div className="zp-registration-cta-panel">
            <CtaDecorativeWaves className="zp-registration-cta-waves" />
            <div className="zp-registration-cta-decoration-bag" aria-hidden="true">
              <ShoppingBag strokeWidth={1.5} />
            </div>
            <Coins className="zp-registration-cta-decoration-coin" strokeWidth={1.5} aria-hidden="true" focusable="false" />
            <div className="zp-registration-cta-content">
              <span className="zp-registration-cta-eyebrow">YOUR NEXT STEP</span>
              <h2 className="zp-registration-cta-title" id={headingId}>
                Your ZayloPe journey<span className="zp-registration-cta-heading-break"> </span>starts here.
              </h2>
              <p className="zp-registration-cta-description">
                Discover products. Share links. Earn eligible rewards.
              </p>
            </div>
            <div className="zp-registration-cta-actions">
              <Link className="zp-registration-cta-button join-zaylope-action" to="/register">
                <JoinZayloPeLabel />
              </Link>
            </div>
            <small className="zp-registration-cta-disclosure">
              {DISCLOSURE}
              {additionalDisclosure ? <> {additionalDisclosure}</> : null}
            </small>
          </div>
        </div>
      </div>
    </section>
  );
}
