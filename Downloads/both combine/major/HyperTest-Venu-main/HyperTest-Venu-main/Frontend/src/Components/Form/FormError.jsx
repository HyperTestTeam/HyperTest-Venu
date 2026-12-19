export default function FormError({ id, message, className = '' }) {
  if (!message) return null;
  return (
    <small
      id={id}
      className={className ? `zp-form-error ${className}` : 'zp-form-error'}
      role="alert"
    >
      {message}
    </small>
  );
}
