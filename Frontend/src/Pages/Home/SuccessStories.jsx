import { useRef } from 'react';
import './HomeSections.css';

const stages = [
  { name: 'Discover', detail: 'Explore eligible products when product discovery becomes available.', status: 'Planned journey' },
  { name: 'Share', detail: 'Create and share a personal link when the programme enables link tools.', status: 'Planned journey' },
  { name: 'Track', detail: 'Follow attributed orders and their review status when tracking is available.', status: 'Planned journey' },
  { name: 'Review', detail: 'Review approved commissions for qualifying purchases. Earnings are not guaranteed.', status: 'Eligibility applies' },
];

export default function SuccessStories() {
  const sliderRef = useRef(null);
  const slide = direction => {
    const slider = sliderRef.current;
    const card = slider?.querySelector('.success-card');
    if (!card) return;
    slider.scrollBy({ left: direction * (card.getBoundingClientRect().width + 14), behavior: 'smooth' });
  };
  return <section className="success-section" aria-labelledby="home-journey-title">
    <div className="success-container">
      <h2 id="home-journey-title">The member journey</h2>
      <div className="success-carousel">
        <button className="success-arrow success-left" onClick={() => slide(-1)} aria-label="Previous stage" type="button">←</button>
        <div className="success-slider" ref={sliderRef}>
          {stages.map(stage => <article className="success-card" key={stage.name}>
            <div className="success-card-header"><div className="success-user-info"><h3>{stage.name}</h3></div></div>
            <div className="success-divider" />
            <div className="success-review"><p>{stage.detail}</p><span>{stage.status}</span></div>
          </article>)}
        </div>
        <button className="success-arrow success-right" onClick={() => slide(1)} aria-label="Next stage" type="button">→</button>
      </div>
    </div>
  </section>;
}
