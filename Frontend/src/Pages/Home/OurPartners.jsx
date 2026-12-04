import "./HomeSections.css";
import BrandLogo from '../../Components/BrandLogo/BrandLogo';

export default function OurPartners() {
  return (
    <section className="partners-section" aria-labelledby="partners-title">
      <div className="partners-container">
        <header className="partners-heading">
          <h2 id="partners-title">Connected Commerce</h2>
          <p>A place to explore how shopping and sharing may connect.</p>
        </header>

        <div className="partners-logos">
          <article className="partner-logo">
            <div className="partner-brand-lockup">
              <h3><BrandLogo linked={false} /></h3>
            </div>
            <p className="partner-label">ZayloPe ecosystem</p>
            <p className="partner-description">
              Product discovery and affiliate tools are planned, subject to programme eligibility.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
