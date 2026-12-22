import review from '../../assets/withdrawal/withdrawal-review.svg';
import processing from '../../assets/withdrawal/withdrawal-processing.svg';
import success from '../../assets/withdrawal/withdrawal-success.svg';
import './withdrawal-artwork.css';

const ARTWORK = Object.freeze({
  review,
  processing,
  completed: success,
});

export default function WithdrawalArtwork({ state }) {
  const src = ARTWORK[state];
  if (!src) return null;

  return (
    <span className={`zp-withdrawal-artwork-wrap${state === 'completed' ? ' is-completed' : ''}`} aria-hidden="true">
      {state === 'completed' && <span className="zp-withdrawal-ripple" />}
      <img className="zp-withdrawal-artwork" src={src} alt="" width="112" height="112" />
    </span>
  );
}
