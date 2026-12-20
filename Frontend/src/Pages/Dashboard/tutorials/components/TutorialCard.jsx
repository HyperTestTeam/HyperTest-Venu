import { BookOpen } from 'lucide-react';
import './TutorialCard.css';

export default function TutorialCard({ tutorial, onSelect }) {
  return <button type="button" className="af-yt-card" onClick={() => onSelect(tutorial)} aria-label={`${tutorial.title} — Read guide`}>
    <div className="af-yt-thumb-wrap"><img src={tutorial.thumbnail} alt="" width="1280" height="720" loading="lazy" draggable="false" /><span className="af-yt-play-badge" aria-hidden="true"><BookOpen size={20} /></span></div>
    <span className="af-yt-title">{tutorial.title}</span>
    <span className="af-guide-action">Read guide</span>
  </button>;
}
