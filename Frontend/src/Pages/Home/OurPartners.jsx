import "./HomeSections.css";
import { Handshake } from 'lucide-react';
import shoppingLogo from '../../assets/brand/zaylo-shopping-cart.webp';

export default function OurPartners() {
  return (
    <section className="partners-section" aria-labelledby="partners-title">
      <div className="partners-container">
        <header className="partners-heading">
          <h2 id="partners-title">Partnered with ZAYLO</h2>
          <p>Discover. Share. Earn together.</p>
        </header>

        <div className="partners-logos">
          <article className="partner-logo">
            <div className="partner-artwork-wrap">
              <img className="partner-logo-image" src={shoppingLogo} width="1672" height="941" alt="ZAYLO e-commerce shopping cart logo with yellow and green shopping bags and original wordmark" loading="lazy" decoding="async" />
            </div>
            <div className="partner-copy">
              <p className="partner-label"><Handshake size={20} strokeWidth={2.4} aria-hidden="true" />Our Shopping Partner</p>
              <p className="partner-description">Discover products from ZAYLO, share affiliate links and earn rewards on eligible purchases.</p>
              <p className="partner-eligibility">Programme participation and reward approval depend on eligibility and qualifying purchases. Earnings are not guaranteed.</p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
