import { Link } from 'react-router-dom';
import Icon from './HowIcon';
import commerceArt from '../../assets/about-final-commerce.webp';
import commerceArtSmall from '../../assets/about-final-commerce-640.webp';
import HowProcess from './HowProcess';
import './HowShared.css';
import './Howitworkspage.css';

export default function HowItWorksPage() {
  return <main className="how-page" id="how-main">
    <section className="how-hero" aria-labelledby="how-title">
      <div className="public-container how-hero-grid">
        <div className="how-hero-copy">
          <h1 id="how-title">Join. Share. <span>Track. Grow.</span></h1>
          <p className="how-lead">Explore the intended ZayloPe journey, from membership to product sharing and potential earnings on orders that qualify under programme rules.</p>
          <div className="zp-actions">
            <Link className="zp-button zp-secondary" to={'/register'}>Explore Membership</Link>
            <Link className="zp-button zp-primary" to={'/register'}>Get Started <Icon name="arrow" /></Link>
          </div>
        </div>
        <img className="how-hero-art" src={commerceArt} srcSet={`${commerceArtSmall} 640w, ${commerceArt} 1200w`}
          sizes="(max-width: 700px) 92vw, (max-width: 1024px) 48vw, 560px"
          width="1200" height="900" loading="eager" fetchPriority="high" decoding="async"
          alt="A ZayloPe phone surrounded by a product, shopping bags, a referral link and a wallet." />
      </div>
    </section>

    <HowProcess />

    <section className="how-eligibility" aria-labelledby="how-eligibility-title">
      <div className="public-container how-note">
        <span className="how-mark"><Icon name="check" /></span>
        <div>
          <h2 id="how-eligibility-title">When does an order qualify?</h2>
          <p>A purchase must be traced to your link and approved under the programme rules. Delivery, cancellations and returns can affect eligibility. Sharing a link or receiving a click does not itself produce earnings.</p>
        </div>
      </div>
    </section>

    <section className="how-next" aria-labelledby="how-next-title">
      <div className="public-container how-next-inner">
        <div>
          <h2 id="how-next-title">Explore ZayloPe membership</h2>
          <p>Review the current membership terms, then continue through the existing registration and verification flow.</p>
        </div>
        <div className="zp-actions">
          <Link className="zp-button zp-lime" to={'/register'}>Explore Membership <Icon name="arrow" /></Link>
          <Link className="zp-button how-register" to={'/register'}>Get Started</Link>
        </div>
      </div>
    </section>
  </main>;
}
