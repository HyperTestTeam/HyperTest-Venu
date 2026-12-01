
import { Link } from "react-router-dom";
import Navbar from "../../Components/Navbar/Navbar";
import Footer from "../../Components/Footer/Footer";
import "./About.css";

export default function About() {
    
const features = [
    {
        icon: "🛍️",
        title: "Shop Smarter",
        description:
            "Discover amazing deals and offers from your favourite online stores."
    },
    {
        icon: "💰",
        title: "Earn More",
        description:
            "Share products and deals with others and earn commissions through successful purchases."
    },
    {
        icon: "🔗",
        title: "Easy Sharing",
        description:
            "Convert product links into profit links and share them across your social platforms."
    },
    {
        icon: "🎁",
        title: "Exclusive Benefits",
        description:
            "Enjoy exciting shopping offers, rewards, and additional benefits through ZayloPe."
    }
];


    const steps = [
        {
            number: "01",
            title: "Join ZayloPe",
            description:
                "Register with ZayloPe and become part of our affiliate earning community."
        },
        {
            number: "02",
            title: "Discover Deals",
            description:
                "Explore products, stores, and exciting offers available on the platform."
        },
        {
            number: "03",
            title: "Share Profit Links",
            description:
                "Convert product links into profit links and share them with your network."
        },
        {
            number: "04",
            title: "Earn Rewards",
            description:
                "Earn commissions when people purchase products through your shared links."
        }
    ];

    return (
        <div className="about-page">

            {/* NAVBAR */}
            <Navbar />

            {/* HERO SECTION */}
            <section className="about-hero">

                <div className="about-hero-content">

                    <span className="about-tag">
                        ABOUT ZAYLOPE
                    </span>

                    <h1>
                        About <span>ZayloPe</span>
                    </h1>

                    <p>
                        Shop Smarter. Share Better. Earn More.
                        Your journey towards smarter shopping and
                        rewarding opportunities starts here.
                    </p>

                    <Link
                        to="/how-it-works"
                        className="about-primary-btn"
                    >
                        Explore How It Works
                    </Link>

                </div>

                {/* HERO ILLUSTRATION */}
                <div className="about-hero-art">

                    <div className="about-circle">

                        <div className="about-shopping-icon">
                            🛍️
                        </div>

                        <div className="floating-icon icon-one">
                            🎁
                        </div>

                        <div className="floating-icon icon-two">
                            💰
                        </div>

                        <div className="floating-icon icon-three">
                            🛒
                        </div>

                        <div className="floating-icon icon-four">
                            🔗
                        </div>

                    </div>

                </div>

            </section>

            {/* INTRODUCTION */}
            <section className="about-intro">

                <span className="about-small-title">
                    WHO WE ARE
                </span>

                <h2>
                    Who We Are
                </h2>

                <p>
                    ZayloPe is an affiliate shopping platform designed
                    to help people discover exciting online shopping
                    deals and earn through product sharing.
                </p>

                <p>
                    Our platform connects shoppers, products, and
                    earning opportunities in one convenient place.
                    We aim to make online shopping more rewarding
                    through simple and accessible affiliate sharing.
                </p>

            </section>

            {/* FEATURES */}
            <section className="about-features">

                <div className="about-section-heading">

                    <span className="about-small-title">
                        OUR FEATURES
                    </span>

                    <h2>Why Choose ZayloPe?</h2>

                    <p>
                        Experience a smarter way to shop, share, and earn.
                    </p>

                </div>

                <div className="about-feature-grid">

                    {features.map((feature, index) => (
                        <div className="about-feature-card" key={index}>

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

                    <h2>How ZayloPe Works</h2>

                    <p>
                        Get started with a few simple steps.
                    </p>

                </div>

                <div className="about-steps">

                    {steps.map((step, index) => (
                        <div className="about-step" key={index}>

                            <span className="step-number">
                                {step.number}
                            </span>

                            <h3>{step.title}</h3>

                            <p>{step.description}</p>

                        </div>
                    ))}

                </div>

            </section>

            {/* MISSION AND VISION */}
            <section className="about-mission">

                <div className="mission-box">

                    <div className="mission-icon">🎯</div>

                    <h2>Our Mission</h2>

                    <p>
                        Our mission is to make affiliate shopping simple
                        and accessible by connecting people with
                        exciting shopping deals and earning opportunities.
                    </p>

                </div>

                <div className="mission-box">

                    <div className="mission-icon">🚀</div>

                    <h2>Our Vision</h2>

                    <p>
                        Our vision is to build a platform where people
                        can shop smarter, share valuable deals, and
                        explore new earning opportunities.
                    </p>

                </div>

            </section>

            {/* CALL TO ACTION */}
            <section className="about-cta">

                <h2>
                    Start Your ZayloPe Journey Today!
                </h2>

                <p>
                    Discover deals, share products, and explore
                    earning opportunities with ZayloPe.
                </p>

                <Link
                    to="/register"
                    className="about-cta-btn"
                >
                    Join ZayloPe
                </Link>

            </section>

            {/* COMMON FOOTER */}
            <Footer />

        </div>
    );
}
