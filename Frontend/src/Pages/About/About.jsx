
import { Link } from "react-router-dom";
import Navbar from "../../Components/Navbar/Navbar";
import "./About.css";

function About() {

    const features = [
        {
            icon: "🛍️",
            title: "Explore Deals",
            description:
                "Discover exciting products, trending items and shopping offers from online stores."
        },
        {
            icon: "🔗",
            title: "Convert Links",
            description:
                "Convert eligible product URLs into affiliate links through our simple platform."
        },
        {
            icon: "📲",
            title: "Share & Earn",
            description:
                "Share your affiliate links with friends and communities through social media."
        },
        {
            icon: "💰",
            title: "Track Earnings",
            description:
                "Keep track of eligible clicks, orders, commissions and transactions."
        }
    ];

    const steps = [
        {
            number: "01",
            title: "Explore Deals",
            description: "Find products and offers you love."
        },
        {
            number: "02",
            title: "Convert Links",
            description: "Create eligible affiliate links."
        },
        {
            number: "03",
            title: "Share Links",
            description: "Share links with your audience."
        },
        {
            number: "04",
            title: "Earn Rewards",
            description:
                "Receive eligible commissions on qualifying purchases."
        }
    ];

    return (
        <div className="about-page">

            {/* COMMON NAVBAR */}
            <Navbar />

            {/* HERO SECTION */}
            <section className="about-hero">

                <div className="about-hero-content">

                    <span className="about-tag">
                        WELCOME TO ZAYLOPE
                    </span>

                    <h1>
                        Discover Deals.
                        <br />
                        Share Products.
                        <br />
                        <span>Earn Together.</span>
                    </h1>

                    <p>
                        Your simple destination for discovering shopping
                        deals, creating affiliate links and exploring
                        earning opportunities.
                    </p>

                    <Link
                        to="/login"
                        className="about-primary-btn"
                    >
                        Get Started →
                    </Link>

                </div>

                <div className="about-hero-art">

                    <div className="about-circle">

                        <div className="about-shopping-icon">
                            🛍️
                        </div>

                        <div className="floating-icon icon-one">
                            💰
                        </div>

                        <div className="floating-icon icon-two">
                            🔗
                        </div>

                        <div className="floating-icon icon-three">
                            📱
                        </div>

                        <div className="floating-icon icon-four">
                            🎁
                        </div>

                    </div>

                </div>

            </section>

            {/* WHO WE ARE */}
            <section className="about-intro">

                <span className="about-small-title">
                    WHO WE ARE
                </span>

                <h2>
                    Welcome to <span>ZAYLOPE</span>
                </h2>

                <p>
                    ZAYLOPE is an affiliate marketing platform designed
                    to make product discovery and link sharing simple.
                    We help users explore online shopping deals, convert
                    eligible product URLs into affiliate links and share
                    them with their friends and communities.
                </p>

            </section>

            {/* FEATURES */}
            <section className="about-features">

                <div className="about-section-heading">

                    <span className="about-small-title">
                        OUR FEATURES
                    </span>

                    <h2>
                        What You Can Do With ZAYLOPE
                    </h2>

                    <p>
                        Everything you need to get started with affiliate
                        link sharing in one place.
                    </p>

                </div>

                <div className="about-feature-grid">

                    {features.map((feature, index) => (

                        <div
                            className="about-feature-card"
                            key={index}
                        >

                            <div className="feature-icon">
                                {feature.icon}
                            </div>

                            <h3>{feature.title}</h3>

                            <p>{feature.description}</p>

                        </div>

                    ))}

                </div>

            </section>

            {/* HOW IT WORKS */}
            <section className="about-how">

                <div className="about-section-heading">

                    <span className="about-small-title">
                        SIMPLE PROCESS
                    </span>

                    <h2>
                        How ZAYLOPE Works
                    </h2>

                    <p>
                        Start exploring affiliate opportunities in four
                        simple steps.
                    </p>

                </div>

                <div className="about-steps">

                    {steps.map((step, index) => (

                        <div
                            className="about-step"
                            key={index}
                        >

                            <div className="step-number">
                                {step.number}
                            </div>

                            <h3>{step.title}</h3>

                            <p>{step.description}</p>

                        </div>

                    ))}

                </div>

            </section>

            {/* MISSION AND VISION */}
            <section className="about-mission">

                <div className="mission-box">

                    <div className="mission-icon">
                        🎯
                    </div>

                    <h2>Our Mission</h2>

                    <p>
                        To make affiliate marketing easier and more
                        accessible through a simple, user-friendly
                        platform that connects people with shopping
                        opportunities.
                    </p>

                </div>

                <div className="mission-box">

                    <div className="mission-icon">
                        🚀
                    </div>

                    <h2>Our Vision</h2>

                    <p>
                        To build a trusted platform where discovering
                        products, sharing useful deals and exploring
                        earning opportunities come together.
                    </p>

                </div>

            </section>

            {/* CALL TO ACTION */}
            <section className="about-cta">

                <h2>
                    Ready to Explore ZAYLOPE?
                </h2>

                <p>
                    Discover deals, convert eligible links and share
                    products with your community.
                </p>

                <Link
                    to="/login"
                    className="about-cta-btn"
                >
                    Join ZAYLOPE →
                </Link>

            </section>

            {/* FOOTER */}
            <footer className="about-footer">

                <div className="footer-logo">
                    ZayloPe
                </div>

                <p>
                    Discover Deals. Share Products. Explore Opportunities.
                </p>

                <div className="footer-links">

                    <Link to="/">
                        Home
                    </Link>

                    <Link to="/about">
                        About Us
                    </Link>

                    <Link to="/login">
                        Login / Signup
                    </Link>

                </div>

                <div className="footer-bottom">
                    © 2026 ZAYLOPE. All Rights Reserved.
                </div>

            </footer>

        </div>
    );
}

export default About;
