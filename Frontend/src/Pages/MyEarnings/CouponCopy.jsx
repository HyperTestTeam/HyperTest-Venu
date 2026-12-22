import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { COUPON_MODAL_TIMINGS } from './couponCelebrationMotion';

export default function CouponCopy({ code, label = 'Copy coupon code' }) {
  const [feedback, setFeedback] = useState('');
  const timer = useRef(null);
  const version = useRef(0);

  useEffect(() => () => {
    version.current += 1;
    clearTimeout(timer.current);
  }, []);

  async function copy() {
    const attempt = ++version.current;
    clearTimeout(timer.current);
    let message;
    try {
      await navigator.clipboard.writeText(code);
      message = 'Copied';
    } catch {
      message = 'Select and copy the code.';
    }
    if (attempt !== version.current) return;
    setFeedback(message);
    timer.current = setTimeout(() => setFeedback(''), COUPON_MODAL_TIMINGS.copiedFeedbackMs);
  }

  const copied = feedback === 'Copied';
  const Icon = copied ? Check : Copy;
  return <div className="ep-copy">
    <button className={`ep-button${copied ? ' ep-is-copied' : ''}`} type="button" onClick={copy} aria-label={copied ? `Copied coupon ${code}` : label}>
      <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
      {copied ? 'Copied!' : 'Copy'}
    </button>
    <div className={feedback && !copied ? 'ep-small' : 'ep-sr'} role="status">
      {copied ? 'Coupon code copied to clipboard.' : feedback}
    </div>
  </div>;
}
