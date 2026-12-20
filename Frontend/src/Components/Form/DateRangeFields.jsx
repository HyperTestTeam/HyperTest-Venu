export default function DateRangeFields({ id, from, to, invalid, onChange, max, error }) {
  const errorId = invalid ? `${id}-error` : undefined;

  return <>
    <label htmlFor={`${id}-from`}>From Date
      <input id={`${id}-from`} type="date" value={from} max={to && (!max || to < max) ? to : max}
        aria-invalid={invalid} aria-describedby={errorId}
        onChange={event => onChange({ from: event.target.value, to })} />
    </label>
    <label htmlFor={`${id}-to`}>To Date
      <input id={`${id}-to`} type="date" value={to} min={from || undefined} max={max}
        aria-invalid={invalid} aria-describedby={errorId}
        onChange={event => onChange({ from, to: event.target.value })} />
    </label>
    {invalid && <p id={errorId} className="ep-error" role="alert">{error || 'To Date must be on or after From Date.'}</p>}
  </>;
}
