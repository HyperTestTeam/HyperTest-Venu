import usersRound from '../../assets/audience-icons/users-round.svg';
import { CommerceObject } from './CommerceHeroScene';

const iconContent = {
  arrow: <path d="M4.5 12h14m-5.5-5.5L18.5 12 13 17.5" />,
  bag: <><path d="M5 8h14l1 12H4L5 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4" /></>,
};

export default function AboutIcon({ name, ...props }) {
  if (name === 'user') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" {...props}>
        <image href={usersRound} x="0" y="0" width="24" height="24" />
      </svg>
    );
  }

  if (name === 'link' || name === 'check' || name === 'reward') {
    const { className = '', width = 24, height = 24, ...svgProps } = props;
    return (
      <CommerceObject
        kind={name}
        className={`about-icon-commerce-object ${className}`.trim()}
        width={width}
        height={height}
        {...svgProps}
      />
    );
  }

  const content = iconContent[name];
  if (!content) throw new Error(`Unknown About icon: ${name}`);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {content}
    </svg>
  );
}
