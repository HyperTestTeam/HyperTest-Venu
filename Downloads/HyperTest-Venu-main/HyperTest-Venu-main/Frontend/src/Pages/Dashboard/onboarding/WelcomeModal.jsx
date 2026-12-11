import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import AffiliateDialog from '../components/AffiliateDialog';
import { affiliatePath } from '../DashboardCompat';
import './WelcomeModal.css';

const steps = [
  { title: 'Discover products you love', description: 'Explore Zaylo products and discover exciting collections worth sharing.', image: 'onboarding-discover', label: 'Discover', alt: 'A smartphone catalog with a curated collection of Zaylo shopping products' },
  { title: 'Create your affiliate link', description: 'Choose a product and create a shareable affiliate link in a few simple steps.', image: 'onboarding-create-link', label: 'Share', alt: 'A product page connected to a link preview and a copy-link control' },
  { title: 'Share, track and earn', description: 'Share products with your audience and track your affiliate activity in one place.', image: 'onboarding-share-earn', label: 'Earn', alt: 'Product sharing channels alongside sample activity charts and an earnings card' },
];

export default function WelcomeModal({ onClose, onOpened, campaign = null }) {
  const [step, setStep] = useState(0);
  const [scrollFocusable, setScrollFocusable] = useState(false);
  const scrollRef = useRef(null);
  const navigate = useNavigate();
  const current = steps[step];
  useLayoutEffect(() => {
    if (document.querySelector('.af-onboarding[open]')) onOpened?.();
  }, [onOpened]);
  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (!node) return undefined;
    const syncScrollable = () => {
      setScrollFocusable(node.scrollHeight > node.clientHeight + 1);
    };
    syncScrollable();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(syncScrollable);
    observer.observe(node);
    return () => observer.disconnect();
  }, [step, campaign]);
  const explore = () => { onClose(); navigate(affiliatePath(campaign.destination)); };
  return <AffiliateDialog title={campaign ? 'Welcome back to ZayloPe!' : 'Welcome to ZayloPe!'} onClose={onClose} className={`af-onboarding${campaign ? ' af-welcome-campaign' : ''}`} hideTitle>
    {titleId => <>
      <header className="af-welcome-header"><h2 id={titleId}>{campaign ? 'Welcome back to ZayloPe!' : 'Welcome to ZayloPe!'}</h2>{!campaign && <p>Discover. Share. Earn.</p>}</header>
      <div
        ref={scrollRef}
        className="af-intro-scroll"
        tabIndex={scrollFocusable ? 0 : undefined}
        role={scrollFocusable ? 'region' : undefined}
        aria-label={scrollFocusable ? 'Welcome details' : undefined}
      >
        {!campaign && <ol className="af-intro-progress" aria-label="Introduction progress">{steps.map((item,index) => <li key={item.image} aria-current={step === index ? 'step' : undefined}><span aria-hidden="true">{index + 1}</span>{item.label}</li>)}</ol>}
        <div className="af-intro-slide">
          <div className="af-intro-illustration"><img src={campaign ? campaign.artwork : `/affiliate/onboarding/${current.image}.svg`} alt={campaign ? '' : current.alt} width="600" height="250" /></div>
          <div className="af-intro-copy" aria-live="polite" aria-atomic="true"><h3>{campaign ? campaign.title : current.title}</h3><p className="af-intro-description">{campaign ? campaign.description : current.description}</p></div>
        </div>
      </div>
      <footer className="af-intro-footer"><div className="af-intro-actions">
        {campaign ? <><button type="button" onClick={onClose}>Maybe later</button><button type="button" className="af-primary" onClick={explore}>{campaign.ctaLabel}<ArrowRight size={16} aria-hidden="true" /></button></> : <>
          {step === 0 ? <button type="button" onClick={onClose}>Skip for now</button> : <button type="button" onClick={() => setStep(step - 1)}><ArrowLeft size={16} aria-hidden="true" />Back</button>}
          <button type="button" className="af-primary" onClick={() => step === 2 ? onClose() : setStep(step + 1)}>{step === 2 ? 'Get started' : 'Continue'}<ArrowRight size={16} aria-hidden="true" /></button>
        </>}
      </div></footer>
    </>}
  </AffiliateDialog>;
}
