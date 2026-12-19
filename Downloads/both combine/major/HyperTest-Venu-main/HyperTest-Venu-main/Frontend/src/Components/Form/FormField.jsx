import FormError from './FormError';

export default function FormField({
  id,
  label,
  htmlFor,
  required = false,
  optional = false,
  hint = '',
  error = '',
  fullWidth = false,
  labelTrailing = null,
  className = '',
  children,
}) {
  const fieldId = htmlFor || id;
  const errorId = error && fieldId ? `${fieldId}-error` : undefined;
  const hintId = hint && fieldId ? `${fieldId}-hint` : undefined;

  const classes = [
    'zp-form-field',
    fullWidth ? 'zp-field-full' : '',
    error ? 'is-invalid' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      {label && (
        <div className="zp-field-label-row">
          <label htmlFor={fieldId}>
            {label}
            {required && <span className="zp-field-required" aria-hidden="true"> *</span>}
            {optional && <span className="zp-field-optional"> (optional)</span>}
          </label>
          {labelTrailing}
        </div>
      )}
      {children}
      {hint && !error && <small id={hintId} className="zp-field-hint">{hint}</small>}
      <FormError id={errorId} message={error} />
    </div>
  );
}
