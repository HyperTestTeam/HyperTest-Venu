
import "./Howitworks.css";

export default function HowItWorks() {
  const steps = [
    {
      number: "01",
      title: "Join ZayloPe",
      description:
        "Join ZayloPe by completing registration and activating your ₹599 membership.",
      icon: "💳",
    },
    {
      number: "02",
      title: "Unlock Benefits",
      description:
        "Get access to ₹599 shopping wallet benefits and ₹2,000 coupons.",
      icon: "🎁",
    },
    {
      number: "03",
      title: "Convert Deals into Profit Links",
      description:
        "Convert normal retailer links into ZayloPe profit links using our link converter.",
      icon: "🔗",
    },
    {
      number: "04",
      title: "Share Deals With Your Friends",
      description:
        "Share converted links on WhatsApp, Facebook, Telegram or any social platform.",
      icon: "📲",
    },
    {
      number: "05",
      title: "Earn Profit On Every Sale",
      description:
        "Earn commissions when someone purchases through your shared profit link.",
      icon: "💰",
    },
  ];

  return (
   <section className="zaylope-how" id="how-it-works">
      <div className="zaylope-how-header">
        <h2>How ZayloPe Works?</h2>
        <p>
          Share deals and turn your everyday recommendations into rewards.
        </p>
      </div>

      <div className="zaylope-how-grid">
        {steps.map((step) => (
          <div className="zaylope-how-card" key={step.number}>
            <div className="zaylope-how-icon">{step.icon}</div>

            <span className="zaylope-how-number">
              STEP {step.number}
            </span>

            <h3>{step.title}</h3>

            <p>{step.description}</p>
          </div>
        ))}
      </div>

      <div className="zaylope-how-cta">
        <a href="/register">Start Earning Now</a>
      </div>
    </section>
  );
}
