import { BadgeCheck, BadgeIndianRupee, ClipboardCheck, CreditCard, Info, Link as LinkIcon, Link2, PackageSearch, ShieldCheck, ShoppingBag, UserRoundPlus, Wallet } from './MembershipIcons';
import { Link } from 'react-router-dom';
import affiliateArt from '../../assets/ecosystem-affiliate.webp';
import affiliateArtSmall from '../../assets/ecosystem-affiliate-384.webp';
import { BrandMark } from './MembershipIcons';
import { FaqAccordion } from '../About/ClarityFaq';
import Icon from '../Howitworkspage/HowIcon';
const currency = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
const membershipBenefits = { fee: 599 };
import './MembershipShared.css';
import './MembershipPage.css';

const fee = currency(membershipBenefits.fee);

const highlights = [
  { Icon: BadgeIndianRupee, title: fee, detail: 'Membership fee' },
  { Icon: BadgeCheck, title: 'Membership access', detail: 'Under current membership terms' },
  { Icon: ShieldCheck, title: 'OTP verification', detail: 'Choose mobile or email' },
];

const benefits = [
  {
    Icon: ShoppingBag,
    title: 'Discover Products',
    description: 'Explore eligible products to consider sharing when product discovery is available.',
  },
  {
    Icon: Link2,
    title: 'Personal Affiliate Links',
    description: 'Connect recommendations to your account with a personal link when link tools launch.',
  },
  {
    Icon: PackageSearch,
    title: 'Referral Tracking',
    description: 'Follow order attribution and review status when tracking becomes available.',
  },
  {
    Icon: BadgeIndianRupee,
    title: 'Earnings Dashboard',
    description: 'See approved earnings and related activity when the dashboard is available.',
  },
];

const joiningSteps = [
  {
    Icon: UserRoundPlus,
    title: 'Create Account',
    description: 'Enter your basic details to get started.',
  },
  {
    Icon: ShieldCheck,
    title: 'Verify Account',
    description: 'Verify your mobile number or email using OTP.',
  },
  {
    Icon: CreditCard,
    title: 'Activate Membership',
    description: 'Complete your payment and receive confirmation.',
  },
];

const earningSteps = [
  {
    Icon: LinkIcon,
    number: '01',
    title: 'Share Your Link',
    description: 'Share your personalized product link with your network.',
  },
  {
    Icon: ShoppingBag,
    number: '02',
    title: 'Customer Purchase',
    description: 'A customer purchases an eligible product through your link.',
  },
  {
    Icon: ClipboardCheck,
    number: '03',
    title: 'Order Verification',
    description: 'The order is reviewed according to programme terms.',
  },
  {
    Icon: Wallet,
    number: '04',
    title: 'Earn Rewards',
    description: 'Track your approved earnings in your dashboard.',
  },
];

const faqs = [
  {
    question: 'Who can apply for membership?',
    answer: 'Complete a valid registration and verify either your mobile number or email address with an OTP. Additional affiliate programme eligibility conditions may apply.',
  },
  {
    question: 'What is the membership fee and access period?',
    answer: `The current listed fee is ${fee} for membership. Before paying, review the final amount, currency and access terms shown in your payment order.`,
  },
  {
    question: 'Does membership include shopping credits or coupons?',
    answer: 'No wallet credits or coupon amounts are included in the membership terms shown here. Check the terms of any separate offer before relying on it.',
  },
  {
    question: 'How are earnings determined? Are they guaranteed?',
    answer: 'Earnings depend on qualifying purchases attributed to an eligible link and approval under programme terms. Delivery, cancellations and returns can affect an order. Membership, clicks or sharing do not guarantee earnings; rates and payout timing are not published here.',
  },
  {
    question: 'How do I pay?',
    answer: 'After OTP verification, the registration process opens Razorpay checkout. Review the amount and currency shown in your payment order before you pay. Registration is completed after payment is confirmed.',
  },
  {
    question: 'Can I cancel my membership?',
    answer: 'Cancellation terms are not published on the site. Contact ZayloPe support using the details in the page footer to confirm applicable terms before paying.',
  },
  {
    question: 'What is the refund policy?',
    answer: 'Refund terms are not published on the site. Please confirm the applicable terms with ZayloPe support before paying.',
  },
  {
    question: 'How should I protect my account?',
    answer: 'Keep your OTP private and enter it only on the registration page for the application you started. Do not share verification codes with another person.',
  },
];

function MembershipCta({ label, dark = false, secondary = false }) {
  return (
    <div className="member-actions">
      <Link className={`zp-button ${dark ? 'zp-lime' : 'zp-primary'}`} to={'/register'}>
        {label} <Icon name="arrow" />
      </Link>
      {secondary && (
        <Link className="zp-button zp-secondary" to={'/how-it-works'}>
          How It Works
        </Link>
      )}
    </div>
  );
}

export default function MembershipPage() {
  return (
    <main className="membership-page">
      <section className="member-hero" aria-labelledby="member-title">
        <div className="public-container member-section member-hero-grid">
          <div className="member-hero-copy">
            <p className="member-label">ZayloPe Membership</p>
            <h1 id="member-title">One membership. More opportunities.</h1>
            <p className="member-lead">
              A membership for people interested in sharing eligible products through ZayloPe's affiliate programme.
            </p>

            <ul className="member-highlights" aria-label="Membership highlights">
              {highlights.map(({ Icon: HighlightIcon, title, detail }) => (
                <li key={title}>
                  <HighlightIcon size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span><strong>{title}</strong><small>{detail}</small></span>
                </li>
              ))}
            </ul>

            <div className="member-disclosure">
              <p>
                Eligibility and programme terms apply. Cancellation and refund terms are not published on the site; confirm them with support before paying. Review the final amount and currency in your payment order.
              </p>
              <a href="#membership-faq">Read membership FAQs</a>
            </div>
            <MembershipCta label="Become a Member" secondary />
          </div>

          <div className="member-art">
            <img
              src={affiliateArt}
              srcSet={`${affiliateArtSmall} 384w, ${affiliateArt} 768w`}
              sizes="(max-width: 700px) 90vw, (max-width: 1000px) 48vw, 520px"
              width="768"
              height="768"
              loading="eager"
              fetchPriority="high"
              alt="A referral link and community connections on a smartphone beside a wallet."
            />
            <article className="member-pass" aria-label={`ZayloPe membership card, ${fee}, membership access`}>
              <div className="member-pass-brand">
                <BrandMark />
                <span>ZayloPe</span>
                <small>MEMBERSHIP</small>
              </div>
              <div className="member-pass-terms">
                <span>Membership fee</span>
                <strong>{fee}</strong>
                <b>Membership access</b>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="member-benefit-section" aria-labelledby="member-benefits-title">
        <div className="public-container member-section">
          <div className="member-section-heading">
            <div>
              <h2 id="member-benefits-title">Membership benefits</h2>
              <p>These affiliate tools are planned and are not currently available.</p>
            </div>
            <span className="member-planned-key"><span aria-hidden="true" /> Planned features</span>
          </div>
          <div className="member-benefits">
            {benefits.map(({ Icon: BenefitIcon, title, description }) => (
              <article key={title}>
                <div className="member-benefit-topline">
                  <span className="member-icon">
                    <BenefitIcon size={22} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="member-status-tag">Planned</span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="member-join-section" aria-labelledby="member-join-title">
        <div className="member-join-inner">
          <header className="member-join-heading">
            <p className="member-join-label">GETTING STARTED</p>
            <h2 id="member-join-title">Join in 3 simple steps</h2>
            <p className="member-join-subtitle">Your ZayloPe journey starts here.</p>
          </header>
          <ol className="member-timeline" aria-label="Getting started">
            {joiningSteps.map(({ Icon: StepIcon, title, description }, index) => (
              <li key={title}>
                <span className="member-stage">
                  <StepIcon size={32} strokeWidth={1.8} aria-hidden="true" />
                  <span className="member-stage-number" aria-hidden="true">
                    0{index + 1}
                  </span>
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
          <div className="member-join-cta">
            <Link className="zp-button zp-primary member-join-button" to={'/register'}>
              Become a Member <Icon name="arrow" />
            </Link>
          </div>
        </div>
      </section>

      <section className="member-earnings" aria-labelledby="member-earnings-title">
        <div className="member-earnings-inner">
          <header className="member-earnings-heading">
            <p className="member-earnings-label">YOUR EARNING JOURNEY</p>
            <h2 id="member-earnings-title">How You Earn</h2>
            <p className="member-earnings-subtitle">Share products you love and earn from qualifying purchases.</p>
            <p className="member-earnings-status">
              Affiliate links, tracking and dashboard features are planned and are not currently available.
            </p>
          </header>
          <ol className="member-flow" aria-label="Your earning journey">
            {earningSteps.map(({ Icon: StepIcon, number, title, description }) => (
              <li key={title}>
                <div className="member-flow-topline">
                  <span className="member-flow-icon">
                    <StepIcon size={22} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="member-flow-number">{number}</span>
                </div>
                <h3 className="member-flow-title">{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
          <p className="member-earnings-note">
            <Info size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>
              Earnings depend on qualifying purchases, order approval and programme terms, and are not guaranteed. Orders must be attributed under programme rules. Delivery, cancellations and returns can affect eligibility. Rates and payout timing are not published here.
            </span>
          </p>
        </div>
      </section>

      <section className="member-faq-section" id="membership-faq" aria-labelledby="member-faq-title">
        <div className="public-container member-section member-faq-layout">
          <div className="member-faq-intro">
            <h2 id="member-faq-title">Frequently asked questions</h2>
            <p>Review the membership, payment and programme terms before you decide.</p>
          </div>
          <FaqAccordion items={faqs} />
        </div>
      </section>

      <section className="member-final" aria-labelledby="member-final-title">
        <div className="public-container member-section">
          <div>
            <h2 id="member-final-title">Ready to start your journey?</h2>
            <p>Review the terms, then continue when you are ready.</p>
            <small>Eligibility and programme conditions apply. Earnings are not guaranteed.</small>
          </div>
          <MembershipCta label="Get Started" dark />
        </div>
      </section>
    </main>
  );
}
