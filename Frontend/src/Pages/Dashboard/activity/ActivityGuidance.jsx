import { ChevronDown, Copy, Share2, Wallet } from 'lucide-react';

export default function ActivityGuidance({ firstTime = false }) {
  return <details className="af-activity-guidance" open={firstTime || undefined}>
    <summary><ChevronDown size={16} aria-hidden="true" />How does it work?</summary>
    <ol>
      <li><Copy size={18} aria-hidden="true" /><span>Copy a product link from Zaylo Store.</span></li>
      <li><Share2 size={18} aria-hidden="true" /><span>Share your link with friends, family or customers.</span></li>
      <li><Wallet size={18} aria-hidden="true" /><span>Earn commission on eligible purchases.</span></li>
    </ol>
  </details>;
}
