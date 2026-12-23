import icon from '../assets/brand/zaylope-icon.svg';
import './ZayloPeLoader.css';

export default function ZayloPeLoader({ label = 'Loading ZayloPe…', scope = 'viewport' }) {
  const placement = scope === 'content' ? 'content' : 'viewport';
  return (
    <div className={`zp-brand-loader zp-brand-loader--${placement}`} role="status" aria-live="polite" aria-atomic="true" aria-busy="true">
      <span className="zp-brand-loader-mark" aria-hidden="true">
        <span className="zp-brand-loader-ring" />
        <img className="zp-brand-loader-icon" src={icon} width="52" height="52" loading="eager" fetchPriority="high" decoding="async" alt="" />
      </span>
      <span className="zp-brand-loader-message">{typeof label === 'string' ? label.replace(/\.{3}$/, '…') : label}</span>
    </div>
  );
}
