
import "./HowItWorks.css";

export default function HowItWorks() {
  const steps = [
    {
      number: "01",
      title: "Search for deals by joining ZayloPe",
      description:
        "Join ZayloPe for free and find deals from popular online shopping brands.",
      icon: "🛍️",
    },
    {
      number: "02",
      title: "Convert Deals into Profit Links",
      description:
        "Convert normal retailer links into ZayloPe profit links using our link converter.",
      icon: "🔗",
    },
    {
      number: "03",
      title: "Share Deals With Your Friends",
      description:
        "Share converted links on WhatsApp, Facebook, Telegram or any social platform.",
      icon: "📲",
    },
    {
      number: "04",
      title: "Earn Profit On Every Sale",
      description:
        "Earn commissions when someone purchases through your shared profit link.",
      icon: "💰",
    },
  ];

  return (
    <section className="extrape-how" id="how-it-works">
      <div className="extrape-how-header">
        <h2>How ZayloPe Works?</h2>
        <p>Share deals and turn your everyday recommendations into rewards.</p>
      </div>

      <div className="extrape-how-grid">
        {steps.map((step) => (
          <div className="extrape-how-card" key={step.number}>
            <div className="extrape-how-icon">{step.icon}</div>

            <span className="extrape-how-number">
              STEP {step.number}
            </span>

            <h3>{step.title}</h3>

            <p>{step.description}</p>
          </div>
        ))}
      </div>

      <div className="extrape-how-cta">
        <a href="/register">Start Earning Now</a>
      </div>
    </section>
  );
}
