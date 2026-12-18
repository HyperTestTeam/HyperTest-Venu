import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordInput({
  ref,
  id,
  name,
  value = '',
  onChange,
  onBlur,
  placeholder = '',
  autoComplete = 'current-password',
  minLength,
  required = false,
  disabled = false,
  error = '',
  toggleLabel = 'password',
  visible: controlledVisible,
  onToggleVisible,
  className = '',
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  ...rest
}) {
  const [internalVisible, setInternalVisible] = useState(false);
  const isControlled = typeof controlledVisible === 'boolean';
  const isVisible = isControlled ? controlledVisible : internalVisible;

  const handleToggle = () => {
    if (isControlled) {
      onToggleVisible?.(!isVisible);
    } else {
      setInternalVisible((current) => !current);
    }
  };

  const describedBy = [ariaDescribedBy, error && id ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <div
      className={[
        'zp-password-wrap',
        error ? 'is-invalid' : '',
        disabled ? 'is-disabled' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      <input
        ref={ref}
        id={id}
        type={isVisible ? 'text' : 'password'}
        name={name}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        minLength={minLength}
        required={required}
        disabled={disabled}
        aria-invalid={ariaInvalid ?? Boolean(error)}
        aria-describedby={describedBy}
        className="zp-input zp-password-input"
        {...rest}
      />
      <button
        type="button"
        className="zp-password-toggle account-password-toggle"
        onClick={handleToggle}
        disabled={disabled}
        aria-label={isVisible ? `Hide ${toggleLabel}` : `Show ${toggleLabel}`}
        aria-pressed={isVisible}
      >
        {isVisible ? <EyeOff size={18} strokeWidth={2} aria-hidden="true" /> : <Eye size={18} strokeWidth={2} aria-hidden="true" />}
      </button>
    </div>
  );
}
