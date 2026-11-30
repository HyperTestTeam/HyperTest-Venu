
import { Link } from "react-router-dom";
import "./Howitworkspage.css";

function Howitworkspage() {
    const steps = [
        {
            number: "01",
            icon: "🛍️",
            title: "Discover Shopping Deals",
            description: "Explore products and offers from different shopping platforms."
        },
        {
            number: "02",
            icon: "🔗",
            title: "Create Your Earning Link",
            description: "Convert eligible product URLs into affiliate links using ZAYLOPE."
        },
        {
            number: "03",
            icon: "📱",
            title: "Share With Others",
            description: "Share your links through WhatsApp, Telegram and other permitted platforms."
        },
        {
            number: "04",
            icon: "🛒",
            title: "Eligible Purchases",
            description: "When someone makes a qualifying purchase through your link, the affiliate program may record it."
        },
        {
            number: "05",
            icon: "📊",
            title: "Track Your Activity",
            description: "Check your clicks, eligible orders and commission updates."
        },
        {
            number: "06",
            icon: "💰",
            title: "Review Your Earnings",
            description: "View approved commissions according to the affiliate program rules."
        }
    ];

    return (
        <div className="full-how-page">

            <section className="full-how-hero">
                <span className="full-how-tag">THE ZAYLOPE GUIDE</span>

                <h1>
                    How Does <span>ZAYLOPE</span> Work?
                </h1>

                <p>
                    Discover how to explore products, create affiliate links,
                    share deals and monitor your activity through one platform.
                </p>

                <Link to="/login" className="full-how-button">
                    Get Started →
                </Link>
            </section>

            <section className="full-how-steps">

                <div className="full-how-heading">
                    <span>YOUR COMPLETE GUIDE</span>
                    <h2>Six Simple Steps</h2>
                    <p>Understand the complete ZAYLOPE journey.</p>
                </div>

                <div className="full-how-grid">
                    {steps.map((step) => (
                        <div className="full-how-card" key={step.number}>
                            <div className="full-how-card-top">
                                <span>{step.number}</span>
                                <span className="full-how-icon">{step.icon}</span>
                            </div>

                            <h3>{step.title}</h3>
                            <p>{step.description}</p>
                        </div>
                    ))}
                </div>

            </section>

            <section className="full-how-features">
                <div>
                    <span>SMART LINK SHARING</span>
                    <h2>One Place to Manage Your Affiliate Activity</h2>
                    <p>
                        ZAYLOPE brings important affiliate activities together.
                        Explore supported products, organize your links and
                        review available reports from your account.
                    </p>
                </div>

                <div className="full-how-feature-list">
                    <div>✓ Product and deal discovery</div>
                    <div>✓ Affiliate link management</div>
                    <div>✓ Sharing through supported platforms</div>
                    <div>✓ Click and order activity reports</div>
                    <div>✓ Commission status updates</div>
                </div>
            </section>

            <section className="full-how-note">
                <h2>Important Information</h2>
                <p>
                    Affiliate commissions are not guaranteed. They depend on
                    qualifying purchases, affiliate partner policies,
                    tracking and approval conditions.
                </p>
            </section>

            <section className="full-how-cta">
                <h2>Start Exploring ZAYLOPE</h2>
                <p>Discover deals and learn how affiliate links work.</p>
                <Link to="/login">Join ZAYLOPE →</Link>
            </section>

        </div>
    );
}

export default Howitworkspage;
