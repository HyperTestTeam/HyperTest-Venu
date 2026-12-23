import { Link } from 'react-router-dom';
import CtaDecorativeWaves from '../../Components/CtaDecorativeWaves';
import JoinZayloPeLabel from '../../Components/JoinZayloPeLabel';
import Icon from './HowIcon';
import { Coins, ShoppingBag } from 'lucide-react';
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
          <p className="how-lead">Join ZayloPe, discover products, share your affiliate links and earn rewards on eligible purchases.</p>
          <div className="zp-actions">
            <Link className="zp-button zp-primary join-zaylope-action" to={'/register'}><JoinZayloPeLabel /></Link>
            <Link className="zp-button zp-secondary" to={'/membership'}>Explore Membership <Icon name="arrow" strokeWidth={2.4} /></Link>
          </div>
        </div>
        <div className="how-hero-art-frame">
          <img className="how-hero-art" src={commerceArt} srcSet={`${commerceArtSmall} 640w, ${commerceArt} 1200w`}
            sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1024px) 46vw, 560px"
            width="1200" height="900" loading="eager" fetchPriority="high" decoding="async"
            alt="A ZayloPe phone surrounded by a product, shopping bags, a referral link and a wallet." />
        </div>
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
      <div className="public-container how-next-shell">
        <div className="how-next-inner">
          <CtaDecorativeWaves className="how-next-waves" />
          <ShoppingBag className="how-next-decoration how-next-decoration-top" size={20} strokeWidth={1.5} aria-hidden="true" />
          <Coins className="how-next-decoration how-next-decoration-bottom" size={20} strokeWidth={1.5} aria-hidden="true" />
          <div className="how-next-copy">
            <p className="how-next-eyebrow">TAKE THE NEXT STEP</p>
            <h2 id="how-next-title">Ready to become a ZayloPe member?</h2>
            <p className="how-next-description">Explore membership benefits and start your journey.</p>
          </div>
          <div className="zp-actions how-next-actions">
            <Link className="zp-button zp-lime how-next-primary" to={'/membership'}>
              Explore Membership <Icon className="how-next-arrow" name="arrow" strokeWidth={2.5} />
            </Link>
            <Link className="zp-button how-register how-next-register join-zaylope-action" to={'/register'}>
              <JoinZayloPeLabel />
            </Link>
          </div>
          <small className="how-next-disclosure">Review membership terms before joining. Eligibility and programme conditions apply. Earnings are not guaranteed.</small>
        </div>
      </div>
    </section>
  </main>;
}
