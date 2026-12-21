import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Copy, Share2, Wallet } from 'lucide-react';
import AffiliateDialog from '../components/AffiliateDialog';
import { affiliatePath } from '../DashboardCompat';
import { welcomeConfig } from './welcomeConfig';
import './WelcomeModal.css';

const steps = [{ label: 'Copy', Icon: Copy }, { label: 'Share', Icon: Share2 }, { label: 'Earn', Icon: Wallet }];

export default function WelcomeModal({ onClose, onOpened, variant = 'registration', restoreFocusTo = null }) {
  const { title, description, artwork } = welcomeConfig[variant] || welcomeConfig.night;
  const descriptionId = useId();
  const [closing, setClosing] = useState(false);
  const [scrollFocusable, setScrollFocusable] = useState(false);
  const scrollRef = useRef(null);
  const closingRef = useRef(false);
  const timer = useRef(null);
  const navigate = useNavigate();

  useLayoutEffect(() => { onOpened?.(); }, [onOpened]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    const node = scrollRef.current;
    const sync = () => setScrollFocusable(node.scrollHeight > node.clientHeight + 1);
    sync();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const dismiss = (explore = false) => {
    if (closingRef.current) return;
    closingRef.current = true;
    const finish = () => {
      onClose();
      if (explore) navigate(affiliatePath('store'));
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
    else {
      setClosing(true);
      timer.current = setTimeout(finish, 150);
    }
  };

  return <AffiliateDialog title={title} onClose={() => dismiss()} hideTitle
    describedBy={descriptionId} closeLabel="Close welcome" restoreFocusTo={restoreFocusTo}
    className={`af-onboarding${closing ? ' af-welcome-closing' : ''}`}>
    {titleId => <>
      <div ref={scrollRef} className="af-intro-scroll" tabIndex={scrollFocusable ? 0 : undefined}
        role={scrollFocusable ? 'region' : undefined} aria-label={scrollFocusable ? 'Welcome details' : undefined}>
        <div className="af-intro-illustration"><img src={artwork} alt="" width="640" height="320" /></div>
        <header className="af-welcome-header"><h2 id={titleId}>{title}</h2></header>
        <p id={descriptionId} className="af-intro-description">{description}</p>
        {variant === 'registration' && <ol className="af-intro-progress" aria-label="How sharing works">
          {steps.map(({ label, Icon }) => <li key={label}><Icon size={18} aria-hidden="true" /><span>{label}</span></li>)}
        </ol>}
      </div>
      <footer className="af-intro-footer"><div className="af-intro-actions">
        <button type="button" className="af-primary" onClick={() => dismiss(true)}>Explore Products<ArrowRight size={18} aria-hidden="true" /></button>
        <button type="button" onClick={() => dismiss()}>Maybe later</button>
      </div></footer>
    </>}
  </AffiliateDialog>;
}
