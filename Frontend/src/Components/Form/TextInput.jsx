export default function TextInput({
  ref,
  id,
  error = '',
  className = '',
  leading = null,
  trailing = null,
  ...rest
}) {
  const hasAdornment = Boolean(leading || trailing);
  const describedBy = [rest['aria-describedby'], error && id ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ') || undefined;

  const inputNode = (
    <input
      ref={ref}
      id={id}
      className={['zp-input', !hasAdornment ? className : ''].filter(Boolean).join(' ')}
      aria-invalid={rest['aria-invalid'] ?? Boolean(error)}
      aria-describedby={describedBy}
      {...rest}
    />
  );

  if (!hasAdornment) return inputNode;

  return (
    <div className={['zp-input-wrap', error ? 'is-invalid' : '', className].filter(Boolean).join(' ')}>
      {leading && <span className="zp-input-adornment is-leading" aria-hidden="true">{leading}</span>}
      {inputNode}
      {trailing && <span className="zp-input-adornment is-trailing">{trailing}</span>}
    </div>
  );
}
