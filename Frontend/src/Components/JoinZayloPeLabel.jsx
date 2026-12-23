import { UserRoundPlus } from '../Pages/Membership/MembershipIcons';
import './JoinZayloPeLabel.css';

export default function JoinZayloPeLabel() {
  return (
    <span className="join-zaylope-label">
      <UserRoundPlus
        aria-hidden="true"
        className="join-zaylope-icon"
        size={20}
        strokeWidth={2.5}
      />
      <span>Join ZayloPe</span>
    </span>
  );
}
