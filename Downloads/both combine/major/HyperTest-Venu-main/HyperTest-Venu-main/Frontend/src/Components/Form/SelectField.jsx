import { ChevronDown } from 'lucide-react';
import { normalizeSelectOptions } from './selectOptions';

export default function SelectField({
  ref,
  id,
  options = [],
  placeholder = '',
  error = '',
  loading = false,
  disabled = false,
  compact = false,
  className = '',
  value = '',
  ...rest
}) {
  const normalized = normalizeSelectOptions(options);
  const describedBy = [rest['aria-describedby'], error && id ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <div
      className={[
        'zp-native-select-wrap',
        compact ? 'is-compact' : '',
        error ? 'is-invalid' : '',
        disabled || loading ? 'is-disabled' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      <select
        ref={ref}
        id={id}
        className="zp-native-select"
        value={value}
        disabled={disabled || loading}
        aria-invalid={rest['aria-invalid'] ?? Boolean(error)}
        aria-describedby={describedBy}
        {...rest}
      >
        {placeholder && (
          <option value="">{loading ? 'Loading options…' : placeholder}</option>
        )}
        {normalized.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown size={18} strokeWidth={2} className="zp-select-chevron" aria-hidden="true" />
    </div>
  );
}
