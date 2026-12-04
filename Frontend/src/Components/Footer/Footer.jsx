import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import './Footer.css';

const links = [['Home', '/'], ['About Us', '/about'], ['How It Works', '/how-it-works'], ['Membership', '/membership']];
const navIcons = {
  Home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" />,
  'About Us': <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9h.01" /></>,
  'How It Works': <><rect x="3" y="4" width="6" height="6" rx="1" /><rect x="15" y="14" width="6" height="6" rx="1" /><path d="M9 7h4a3 3 0 0 1 3 3v4M15 17h-4a3 3 0 0 1-3-3v-4" /></>,
  Membership: <><circle cx="12" cy="8" r="3" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
  faq: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1.1-1.5 2m0 3h.01" /></>,
  email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  phone: <path d="M6 3h3l2 5-2 1a12 12 0 0 0 6 6l1-2 5 2v3c0 1-1 2-2 2C10 20 4 14 4 5c0-1 1-2 2-2Z" />,
  payment: <><path d="M12 3 20 6v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6Z" /><path d="m8 12 3 3 5-6" /></>,
};
function FooterIcon({ name }) { return <svg className="footer-link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{navIcons[name]}</svg>; }
const icons = {
  instagram: <><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="17.5" cy="6.5" r="1"/></>,
  facebook: <path d="M14 22v-9h3l.5-4H14V7c0-1 .3-2 2-2h2V1h-3c-4 0-6 3-6 6v2H6v4h3v9Z"/>,
  youtube: <><path d="M22 7s-.2-2-2-2.5C18 4 12 4 12 4s-6 0-8 .5C2.2 5 2 7 2 7a34 34 0 0 0 0 10s.2 2 2 2.5C6 20 12 20 12 20s6 0 8-.5c1.8-.5 2-2.5 2-2.5a34 34 0 0 0 0-10Z"/><path d="m10 8 6 4-6 4Z" fill="white"/></>,
  linkedin: <path d="M3 8h4v13H3Zm2-6a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm5 6h4v2c1-2 7-3 7 4v7h-4v-7c0-3-3-3-3 0v7h-4Z"/>,
  x: <path d="M18.9 2H22l-6.8 7.8L23.2 22H17l-4.9-7.4L5.7 22H2.5l7.9-9L.8 2h6.4l4.4 6.7L18.9 2Zm-1.1 18h1.7L6.2 4H4.4Z"/>,
};
function Socials() { return <div className="footer-socials" aria-label="Social media">{Object.entries(icons).map(([name, icon]) => <span key={name} role="img" aria-label={`${name} — link not yet available`}><svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg></span>)}</div>; }
export default function Footer() {
  const footer = useRef(null); const { pathname } = useLocation(); const [visible, setVisible] = useState(false);
  useEffect(() => { const el = footer.current; if (!el || !('IntersectionObserver' in window)) return; const ob = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { el.dataset.entered = 'true'; ob.disconnect(); } }, { threshold: .05 }); ob.observe(el); return () => ob.disconnect(); }, [pathname]);
  useEffect(() => { const update = () => setVisible(window.scrollY > Math.max(640, innerHeight)); update(); addEventListener('scroll', update, { passive: true }); return () => removeEventListener('scroll', update); }, []);
  return <footer ref={footer} className="zaylope-footer"><div className="footer-inner"><div className="footer-container">
    <section className="footer-brand" aria-label="ZayloPe"><Link to="/" className="brand"><span className="brand-icon" aria-hidden="true">Z</span><span>Zaylo<span className="brand-green">Pe</span></span></Link><p className="footer-tagline">Shop. Share. Earn.</p><p>Discover products, share recommendations and explore eligible affiliate opportunities with ZayloPe.</p><Socials /></section>
    <nav className="footer-column footer-quick-links" aria-label="Quick Links"><h2>Quick Links</h2>{links.map(([label, to]) => <Link key={to} to={to}><FooterIcon name={label} /><span>{label}</span></Link>)}</nav>
    <nav className="footer-column" aria-label="Help & Support"><h2>Help &amp; Support</h2><Link to="/membership#membership-faq"><FooterIcon name="faq" /><span>Membership FAQs</span></Link><p>Find answers before your next step.</p></nav>
    <section className="footer-column footer-contact"><h2>Get in Touch</h2><a href="mailto:support@zaylope.com"><FooterIcon name="email" /><span>support@zaylope.com</span></a><a href="tel:+918754649852"><FooterIcon name="phone" /><span>+91 87546 49852</span></a><p className="footer-payment"><FooterIcon name="payment" />Payments via Razorpay</p></section>
  </div><div className="footer-bottom"><span>© {new Date().getFullYear()} ZayloPe. All rights reserved.</span><nav aria-label="Legal"><Link to="/privacy-policy">Privacy Policy</Link></nav><button type="button" className="footer-back-top" style={{ visibility: visible ? 'visible' : 'hidden' }} tabIndex={visible ? 0 : -1} aria-label="Back to top" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}>↑</button></div></div></footer>;
}
