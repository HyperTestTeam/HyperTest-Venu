import BrandLogo from '../BrandLogo/BrandLogo';
import ZayloPeLoader from '../ZayloPeLoader';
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
  label = 'Preparing your workspace...',
  kind = 'startup',
  messageRef = null,
  hint = '',
  ariaBusy = true,
  children = null,
}) {
  const animated = kind === 'startup' && ariaBusy;
  if (animated) return <ZayloPeLoader scope="viewport" label={label} />;
  const message = label;
  return <main className="zp-app-loading" aria-busy={ariaBusy}>
    <BrandLogo linked={false} width={196} />
    {animated ? <span className="zp-app-loading-dots" aria-hidden="true"><i /><i /><i /></span> : <MotionArtwork kind={kind} />}
    <p ref={messageRef} tabIndex={messageRef ? -1 : undefined} className="zp-app-loading-message" role="status" aria-live="polite" aria-atomic="true" aria-label={animated ? `${message}...` : undefined}>
      {animated ? <span aria-hidden="true">{message}<span className="zp-app-loading-ellipsis"><i>.</i><i>.</i><i>.</i></span></span> : label}
    </p>
    {hint && <p className="zp-app-loading-hint">{hint}</p>}
    {children}
  </main>;
}

