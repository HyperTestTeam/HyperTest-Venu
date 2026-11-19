
import "./Footer.css";
import { Link } from "react-router-dom";

export default function Footer() {
    return (
        <footer className="zaylope-footer">

            <div className="footer-container">

                {/* BRAND SECTION */}
                <div className="footer-brand">

                    <Link to="/" className="footer-logo">
                        <span className="footer-logo-icon">Z</span>
                        <span>Zaylo<span>Pe</span></span>
                    </Link>

                    <p className="footer-tagline">
                        #DiscoverDealsShareAndEarn
                    </p>

                </div>

                {/* COMPANY SECTION */}
                <div className="footer-column footer-company">

                    <h3>COMPANY</h3>

                    <a href="#about">About Us</a>
                    <a href="#how-it-works">How it works?</a>
                    <a href="/terms">Terms & Conditions</a>
                    <a href="/privacy">Privacy Policy</a>
                    <a href="/careers">Careers</a>
                    <a href="/deals">Explore Deals</a>
                    <a href="/blog">Zaylope Blog</a>

                </div>

                {/* SOCIAL MEDIA SECTION */}
                <div className="footer-social-column">

                    <h3>FOLLOW US</h3>

                    <div className="footer-social-icons">

                        <a href="#" className="social-icon instagram" aria-label="Instagram">
                            <svg viewBox="0 0 24 24">
                                <rect x="3" y="3" width="18" height="18" rx="5" />
                                <circle cx="12" cy="12" r="4" />
                                <circle cx="17.5" cy="6.5" r="1" />
                            </svg>
                        </a>

                        <a href="#" className="social-icon telegram" aria-label="Telegram">
                            <svg viewBox="0 0 24 24">
                                <path d="M22 2 2 10l7 3 3 9 4-6 5-14Z" />
                                <path d="m9 13 8-7-5 10" />
                            </svg>
                        </a>

                        <a href="#" className="social-icon linkedin" aria-label="LinkedIn">
                            in
                        </a>

                        <a href="#" className="social-icon facebook" aria-label="Facebook">
                            f
                        </a>

                    </div>

                </div>

                {/* CONTACT SECTION */}
                <div className="footer-column footer-contact">

                    <h3>HELP US</h3>

                    <p>
                        Contact us -{" "}
                        <a href="tel:+918754649852">
                            +91 87546 49852
                        </a>
                    </p>

                    <p>
                        Mail us -{" "}
                        <a href="mailto:support@zaylope.com">
                            support@zaylope.com
                        </a>
                    </p>

                </div>

                {/* DOWNLOAD APP SECTION */}
                <div className="footer-app-download">

                    <div className="footer-app-icon">
                        Z
                    </div>

                    <h3>Download ZAYLOPE Now</h3>

                    <a
                        href="https://play.google.com/store"
                        target="_blank"
                        rel="noreferrer"
                        className="google-play-button"
                    >

                        <span className="play-symbol">▶</span>

                        <span className="google-play-text">
                            <small>GET IT ON</small>
                            <strong>Google Play</strong>
                        </span>

                    </a>

                </div>

            </div>

            {/* COPYRIGHT SECTION */}
            <div className="footer-bottom">

                <p>
                    © {new Date().getFullYear()} ZayloPe. All Rights Reserved.
                </p>

            </div>

        </footer>
    );
}
