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
          d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V4a1 1 0 0 1 1-1h9l7.6 7.6a2 2 0 0 1 0 2.8Z"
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
          d="M10 13.5 14 9.5M8.5 15l-1 1a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0M15.5 9l1-1a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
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
        <path
          d="M5 6h15l-1.3 2.5H5V6Zm0 4h14l-1.3 2.5H5V10Zm0 4h7a4 4 0 0 1 0 3H5v-3Zm0 0 9 8h4l-9-8H5Z"
          fill="currentColor"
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
