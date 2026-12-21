import BrandLogo from '../BrandLogo/BrandLogo';
import { motionKinds } from './motionAssets';
import './loading-feedback.css';

// Trusted, locally supplied artwork only; no server-provided SVG/HTML is accepted.
const motionArtwork = import.meta.glob('../../assets/motion/*.svg', { query: '?raw', import: 'default', eager: true });
const profileArtwork = import.meta.glob('../../assets/profile/*.svg', { query: '?raw', import: 'default', eager: true });

export function MotionArtwork({ kind = 'spinner', size, className = '' }) {
  const name = motionKinds[kind] || motionKinds.spinner;
  const markup = motionArtwork[`../../assets/motion/${name}.svg`] || profileArtwork[`../../assets/profile/${name}.svg`] || '';
  return <span className={`zp-motion-art ${className}`.trim()} data-motion-asset={name} aria-hidden="true"
    style={size ? { '--motion-size': `${size}px` } : undefined} dangerouslySetInnerHTML={{ __html: markup }} />;
}

export function LoadingFeedback({ kind = 'spinner', label = 'Loading…', scope = 'section' }) {
  return <div className={`zp-loading-feedback zp-loading-feedback--${scope}`} role="status" aria-busy="true">
    <MotionArtwork kind={kind} /><span>{label}</span>
  </div>;
}

export function AppLoading({
  label = 'Opening ZayloPe…',
  kind = 'startup',
  messageRef = null,
  hint = '',
  ariaBusy = true,
  children = null,
}) {
  return <main className="zp-app-loading" aria-busy={ariaBusy}>
    <BrandLogo linked={false} width={196} />
    <MotionArtwork kind={kind} />
    <p ref={messageRef} tabIndex={messageRef ? -1 : undefined} className="zp-app-loading-message" role="status" aria-live="polite">
      {label}
    </p>
    {hint && <p className="zp-app-loading-hint">{hint}</p>}
    {children}
  </main>;
}

