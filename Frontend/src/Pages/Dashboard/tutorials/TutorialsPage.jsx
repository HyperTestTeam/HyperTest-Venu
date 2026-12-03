import AffiliateCarousel from '../components/AffiliateCarousel';
import TutorialCard from './components/TutorialCard';
import { tutorialGuides } from './tutorialGuideMockData';

export default function TutorialsPage({ onSelectLesson, onReplayIntroduction }) {
  return (
    <>
      <div className="af-page-heading">
        <h1>Little lessons. Confident beginnings.</h1>
        <p>Practical guides for your ZayloPe journey. Readable tutorials, no placeholder videos.</p>
        <button type="button" onClick={onReplayIntroduction}>Replay Introduction</button>
      </div>
      <AffiliateCarousel label="Learning tutorials">
        {tutorialGuides.map(([title, text], index) => (
          <TutorialCard
            key={title}
            title={title}
            text={text}
            index={index}
            onSelect={onSelectLesson}
          />
        ))}
      </AffiliateCarousel>
      <section className="af-panel">
        <h2>Your questions, answered.</h2>
        {tutorialGuides.map(([title, text]) => (
          <details key={title}>
            <summary>{title}</summary>
            <p>{text}</p>
          </details>
        ))}
        <details>
          <summary>Does sharing guarantee earnings?</summary>
          <p>No. Earnings depend on qualifying purchases, returns, campaign rules and commission approval.</p>
        </details>
      </section>
    </>
  );
}
