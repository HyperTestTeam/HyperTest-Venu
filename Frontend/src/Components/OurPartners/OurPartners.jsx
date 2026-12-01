import "./OurPartners.css";
import { BrandMark } from "../PublicLayout/BrandLogo";

export default function OurPartners() {
  return (
    <section className="partners-section" aria-labelledby="partners-title">
      <div className="partners-container">
        <header className="partners-heading">
          <h2 id="partners-title">Our Partner</h2>
          <p>Together, creating more opportunities.</p>
        </header>

        <div className="partners-logos">
          <article className="partner-logo">
            <div className="partner-brand-lockup">
              <BrandMark className="partner-logo-mark" />
              <h3>Zaylo</h3>
            </div>
            <p className="partner-label">Our E-commerce Partner</p>
            <p className="partner-description">
              Connecting shopping with affiliate earning opportunities.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
