import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';

export default function CopyLinkNotice() {
  return <><strong><Check size={18} aria-hidden="true" />Link copied successfully!</strong>
    <span>Share your link with others to earn commission on eligible purchases.</span>
  </>;
}

export function CopyLinkActivityAction() {
  return <><span>Your link is available in My Activity.</span><Link to={affiliatePath('activity')}>View My Activity</Link></>;
}
