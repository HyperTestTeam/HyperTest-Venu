import BrandLogo from '../BrandLogo/BrandLogo';
import { motionKinds } from './motionAssets';
import './loading-feedback.css';

// Trusted, locally supplied artwork only; no server-provided SVG/HTML is accepted.
const artwork = import.meta.glob('../../assets/motion/*.svg', { query: '?raw', import: 'default', eager: true });

export function MotionArtwork({ kind = 'spinner', size, className = '' }) {
  const name = motionKinds[kind] || motionKinds.spinner;
  const markup = artwork[`../../assets/motion/${name}.svg`];
  return <span className={`zp-motion-art ${className}`.trim()} data-motion-asset={name} aria-hidden="true"
    style={size ? { '--motion-size': `${size}px` } : undefined} dangerouslySetInnerHTML={{ __html: markup }} />;
}

export function LoadingFeedback({ kind = 'spinner', label = 'Loading…', scope = 'section' }) {
  return <div className={`zp-loading-feedback zp-loading-feedback--${scope}`} role="status" aria-busy="true">
    <MotionArtwork kind={kind} /><span>{label}</span>
  </div>;
}

export function AppLoading({ label = 'Opening ZayloPe…' }) {
  return <main className="zp-app-loading" aria-busy="true">
    <BrandLogo linked={false} width={200} />
    <LoadingFeedback kind="startup" scope="startup" label={label} />
  </main>;
}

