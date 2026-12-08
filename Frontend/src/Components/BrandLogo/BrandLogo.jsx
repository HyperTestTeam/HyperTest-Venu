import { Link } from 'react-router-dom';
import logo from '../../assets/brand/zaylope-logo.svg';
import icon from '../../assets/brand/zaylope-icon.svg';
import logoOnDark from '../../assets/brand/zaylope-logo-on-dark.svg';
import './BrandLogo.css';

/** Use linked={false} inside existing links or decorative illustrations. */
export default function BrandLogo({ variant = 'full', tone = 'default', className = '', alt = 'ZayloPe', linked = true, width, to = '/', onClick, ...props }) {
  const iconOnly = variant === 'icon';
  const image = <img src={iconOnly ? icon : tone === 'on-dark' ? logoOnDark : logo} alt={alt} width={iconOnly ? 376 : 1412} height="374" decoding="async" draggable="false" />;
  const shared = {
    ...props,
    className: `zp-brand-logo zp-brand-logo--${iconOnly ? 'icon' : 'full'} ${className}`.trim(),
    style: { ...props.style, ...(width ? { '--brand-width': typeof width === 'number' ? `${width}px` : width } : {}) },
  };
  return linked
    ? <Link {...shared} to={to} aria-label={alt ? `${alt} home` : 'ZayloPe home'} onClick={onClick}>{image}</Link>
    : <span {...shared}>{image}</span>;
}
