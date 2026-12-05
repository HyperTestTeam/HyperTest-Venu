
import "./Howtoearn.css";

const steps = [
  {
    number: "1",
    title: "Explore Deals",
    description:
      "Discover exciting deals from retailers like Ajio, Myntra, Adidas and more.",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M20.59 13.41 11 3.83V3H4a1 1 0 0 0-1 1v7h.83l9.58 9.59a2 2 0 0 0 2.83 0l3.35-3.35a2 2 0 0 0 0-2.83Z"
          fill="currentColor"
        />
        <circle cx="7.5" cy="7.5" r="1.5" fill="#00b99a" />
      </svg>
    ),
  },
  {
    number: "2",
    title: "Convert Into Earning Links",
    description:
      "Convert retailer product links into earning links using the Zaylope converter tool.",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    number: "3",
    title: "Share & Earn",
    description:
      "Share your earning links with friends and family. Earn commission on eligible purchases.",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle
          cx="18"
          cy="5"
          r="3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle
          cx="6"
          cy="12"
          r="3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle
          cx="18"
          cy="19"
          r="3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="m8.7 10.5 6.6-4M8.7 13.5l6.6 4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
];

export default function HowToEarn() {
  return (
    <section className="how-earn-section">
      <div className="how-earn-container">
        <div className="how-earn-heading">
          <span>Simple Steps, Smart Earnings</span>
          <h2>How to Earn with Zaylope</h2>
          <p>
            Explore deals, create earning links and share them to earn.
          </p>
        </div>

        <div className="how-earn-grid">
          {steps.map((step) => (
            <div className="how-earn-card" key={step.number}>
              <div className="how-earn-icon">
                {step.icon}
              </div>

              <h3>
                {step.number}. {step.title}
              </h3>

              <p>{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
