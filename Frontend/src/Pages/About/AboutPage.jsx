import { Suspense, lazy, useRef } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../Components/Navbar/Navbar';
import Footer from '../../Components/Footer/Footer';
import { useViewportObserver } from '../../motion/index.js';
import Icon from './AboutIcon';
import './About.css';
import CommerceHeroScene from './CommerceHeroScene';
import WhoWeAre from './WhoWeAre';
import WhyWeExist from './WhyWeExist';
import ClarityFaq from './ClarityFaq';
import './AboutRhythm.css';
import './AboutShared.css';

const ConnectedEcosystem = lazy(() => import('./ConnectedEcosystem'));
const WhatMakesDifferent = lazy(() => import('./WhatMakesDifferent'));
const PeoplePossibilities = lazy(() => import('./PeoplePossibilities'));
const TrustCommitment = lazy(() => import('./TrustCommitment'));
const FinalAboutCta = lazy(() => import('./FinalAboutCta'));

function Actions({ light = false }) {
  return (
    <div className={`about-actions ${light ? 'about-actions-light' : ''}`}>
      <Link className="about-button about-button-primary" to="/register">
        Explore membership <Icon name="arrow" />
      </Link>
      <Link className="about-button about-button-secondary" to="/how-it-works">
        How it works <Icon name="arrow" />
      </Link>
    </div>
  );
}

function AboutPage() {
  const main = useRef(null);
  useViewportObserver(main, {
    selector: '[data-about-reveal]',
    enterClass: 'about-entered',
    activeClass: 'in-view',
    threshold: 0.08,
    rootMargin: '0px 0px -30px 0px',
    once: true,
  });

  return (
    <>
      <Navbar />
      <div className="about-page">
      <main id="about-main" ref={main} tabIndex="-1">
        <section className="about-hero about-container" aria-labelledby="about-title" data-about-reveal>
          <div className="about-hero-copy">
            <p className="about-eyebrow">About ZayloPe</p>
            <h1 id="about-title">
              <span className="about-hero-line">Good finds.</span>
              <span className="about-hero-line">Greater opportunities.</span>
            </h1>
            <p className="about-lead">
              We’re building a connection between everyday shopping, product sharing and eligible affiliate opportunities within the Zaylo ecosystem.
            </p>
            <Actions />
            <p className="about-fineprint">
              Shop. Share. Earn. <span>With eligibility at every step.</span>
            </p>
          </div>
          <CommerceHeroScene />
        </section>

        <WhoWeAre />
        <WhyWeExist />
        <Suspense fallback={<div style={{ minHeight: 240 }} aria-hidden="true" />}>
          <ConnectedEcosystem />
          <WhatMakesDifferent />
          <PeoplePossibilities />
          <TrustCommitment />
        </Suspense>
        <ClarityFaq />
        <Suspense fallback={<div style={{ minHeight: 240 }} aria-hidden="true" />}>
          <FinalAboutCta />
        </Suspense>
      </main>
      </div>
      <Footer />
    </>
  );
}

export default AboutPage;
