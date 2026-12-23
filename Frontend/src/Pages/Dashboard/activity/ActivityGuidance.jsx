import { Copy, HelpCircle, Share2, Wallet } from 'lucide-react';

export default function ActivityGuidance({ firstTime = false }) {
  return (
    <details className="af-activity-guidance" open={firstTime || undefined}>
      <summary aria-label="How it works">
        <HelpCircle size={16} strokeWidth={2.1} aria-hidden="true" />
        <span>How it works</span>
      </summary>
      <ol className="af-activity-guidance-steps">
        <li><Copy size={17} strokeWidth={2.1} aria-hidden="true" /><span>Copy a product link from Zaylo Store.</span></li>
        <li><Share2 size={17} strokeWidth={2.1} aria-hidden="true" /><span>Share your link with friends, family or customers.</span></li>
        <li><Wallet size={17} strokeWidth={2.1} aria-hidden="true" /><span>Earn commission on eligible purchases.</span></li>
      </ol>
    </details>
  );
}
