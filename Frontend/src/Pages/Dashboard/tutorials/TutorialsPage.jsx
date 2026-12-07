import { Link } from 'react-router-dom';
import { GraduationCap, Headset } from 'lucide-react';
import TutorialCarousel from './components/TutorialCarousel';
import { tutorialGuides as existingFaqs } from './tutorialGuideMockData';
import { affiliatePath } from '../DashboardCompat';
import './LearningCentre.css';

const earningsLanguage = text => text.replace(/commissions/gi, 'earnings').replace(/commission/gi, 'earnings');

export default function TutorialsPage({ onReplayIntroduction }) {
  return <div className="lc-page">
    <header className="lc-heading"><GraduationCap size={32} aria-hidden="true" /><h1>Learning Centre</h1><p>Learn, share and grow with ZayloPe.</p></header>
    <TutorialCarousel layout="grid" />
    <section className="lc-faq" aria-labelledby="lc-faq-heading"><h2 id="lc-faq-heading">Frequently Asked Questions</h2><div className="lc-faq-list">{existingFaqs.map(([title, text]) => <details key={title}><summary>{earningsLanguage(title)}<span aria-hidden="true" className="lc-faq-indicator" /></summary><p>{earningsLanguage(text)}</p></details>)}<details><summary>Does sharing guarantee earnings?<span aria-hidden="true" className="lc-faq-indicator" /></summary><p>No. Earnings depend on qualifying purchases, returns, campaign rules and earnings approval.</p></details></div></section>
    <section className="lc-support"><Headset size={28} aria-hidden="true" /><h2>Still need help?</h2><p>Connect with our customer support team.</p><Link className="af-primary" to={affiliatePath('support')}>Contact Us</Link></section>
    {onReplayIntroduction && <div className="lc-introduction"><button type="button" onClick={onReplayIntroduction}>Replay introduction</button></div>}
  </div>;
}
