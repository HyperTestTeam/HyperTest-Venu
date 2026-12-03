
import { useRef } from "react";
import "./Home.css";
import heroArt from "../../assets/zaylope-hero-art.webp";
import heroArtMobile from "../../assets/zaylope-hero-art-768.webp";
import { useNavigate } from "react-router-dom";

const Home = () => {
    const navigate = useNavigate();
    const heroRef = useRef(null);

    const handleHeroPointerMove = (e) => {
        const el = heroRef.current;
        if (!el || window.innerWidth <= 600) return;
        const rect = el.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width - 0.5) * 16;
        const y = ((e.clientY - rect.top) / rect.height - 0.5) * 12;
        el.style.setProperty("--hero-px", `${x.toFixed(1)}px`);
        el.style.setProperty("--hero-py", `${y.toFixed(1)}px`);
    };

    const handleHeroPointerLeave = () => {
        const el = heroRef.current;
        if (!el) return;
        el.style.setProperty("--hero-px", "0px");
        el.style.setProperty("--hero-py", "0px");
    };

    return (
        <div className="home">
            <section
                className="hero"
                ref={heroRef}
                onPointerMove={handleHeroPointerMove}
                onPointerLeave={handleHeroPointerLeave}
            >

                {/* HERO BACKGROUND IMAGE */}
                <img
                    src={heroArt}
                    srcSet={`${heroArtMobile} 768w, ${heroArt} 1774w`}
                    sizes="100vw"
                    width="1774"
                    height="887"
                    loading="eager"
                    fetchPriority="high"
                    alt="ZayloPe Affiliate Marketing"
                    className="hero-background"
                />

                {/* HERO CONTENT */}
                <div className="hero-content">

                    <h1>
                        Shop Smarter.
                        <br />
                        <span>Earn More.</span>
                    </h1>

                    <p>
                        Discover top brands, get exclusive deals
                        <br />
                        and <strong>earn rewards</strong> effortlessly.
                    </p>

                    {/* LOGIN BUTTON */}
                    <button
                        className="login-btn"
                        onClick={() => navigate("/login")}
                    >
                        Start Earning Today
                        <span className="button-arrow">➜</span>
                    </button>

                    {/* HERO FEATURES */}
                    <div className="hero-features">

                        {/* TRUSTED PLATFORM */}
                        <div className="hero-feature">

                            <span className="feature-icon trusted-icon">
                                <svg viewBox="0 0 24 24">
                                    <path d="M12 2L3.5 5.5V11c0 5.2 3.6 9 8.5 11 4.9-2 8.5-5.8 8.5-11V5.5L12 2Z" />
                                    <path d="m8.5 12 2.3 2.3 4.8-5" />
                                </svg>
                            </span>

                            <p>
                                Trusted
                                <br />
                                Platform
                            </p>
                        </div>

                        <div className="feature-divider"></div>

                        {/* INSTANT REWARDS */}
                        <div className="hero-feature">

                            <span className="feature-icon rewards-icon">
                                <svg viewBox="0 0 24 24">
                                    <path d="M13.5 2 5 13h6l-.5 9L19 10h-6l.5-8Z" />
                                </svg>
                            </span>

                            <p>
                                Instant
                                <br />
                                Rewards
                            </p>
                        </div>

                        <div className="feature-divider"></div>

                        {/* TOP BRANDS */}
                        <div className="hero-feature">

                            <span className="feature-icon brands-icon">
                                <svg viewBox="0 0 24 24">
                                    <path d="M12 8v13M3 8h18v13H3zM2 5h20v3H2z" />
                                    <path d="M12 5c-1-5-7-5-7-2 0 2 3 2 7 2ZM12 5c1-5 7-5 7-2 0 2-3 2-7 2Z" />
                                </svg>
                            </span>

                            <p>Top Brands</p>
                        </div>

                    </div>

                </div>

            </section>
        </div>
    );
};

export default Home;
