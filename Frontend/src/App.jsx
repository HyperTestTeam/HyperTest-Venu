
import "./App.css";

import { useEffect, useRef } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";

// Pages
import Navbar from "./Components/Navbar/Navbar";
import Home from "./Pages/Home/Home";
import About from "./Pages/About/About";
import Login from "./Pages/Login/Login";
import Dashboard from "./Pages/Dashboard/Dashboard";
import Register from "./Pages/Register/Register";
import PrivacyPolicy from "./Pages/PrivacyPolicy/PrivacyPolicy";

// Home components
import HowItWorks from "./Pages/Home/Howitworks/Howitworks";
import HowItWorksPage from "./Pages/Howitworkspage/Howitworkspage";

import EarningsCalculator from "./Components/EarningsCalculator/EarningsCalculator";
import Howtoearn from "./Components/Howtoearn/Howtoearn";
import OurPartners from "./Components/OurPartners/OurPartners";
import SuccessStories from "./Components/SuccessStories/SuccessStories";
import Footer from "./Components/Footer/Footer";

// Google Client ID from Frontend/.env
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function SaaSReveal({ children }) {
    const ref = useRef(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;

        if (!("IntersectionObserver" in window)) {
            el.classList.add("saas-reveal-visible");
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("saas-reveal-visible");
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
        );

        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return (
        <div ref={ref} className="saas-reveal">
            {children}
        </div>
    );
}

function HomePage() {
    return (
        <>
            <Navbar />
            <Home />
            <SaaSReveal><HowItWorks /></SaaSReveal>
            <SaaSReveal><EarningsCalculator /></SaaSReveal>
            <SaaSReveal><Howtoearn /></SaaSReveal>
            <SaaSReveal><OurPartners /></SaaSReveal>
            <SaaSReveal><SuccessStories /></SaaSReveal>
            <Footer />
        </>
    );
}

function HowItWorksRoute() {
    return (
        <>
            <Navbar />
            <HowItWorksPage />
            <Footer />
        </>
    );
}

function RegisterRoute() {
    return (
        <>
            <Navbar />
            <Register />
            <Footer />
        </>
    );
}

const GLOBAL_REVEAL_SELECTOR = [
    ".about-intro",
    ".about-features",
    ".about-how",
    ".about-mission",
    ".about-cta",
    ".full-how-steps",
    ".full-how-features",
    ".full-how-note",
    ".full-how-cta",
    ".privacy-intro-card",
    ".privacy-card",
    ".z-tutorial-section",
    ".z-section",
    ".z-earning-alert",
    ".z-sale-section",
].join(", ");

function SaaSMotionShell({ children }) {
    const location = useLocation();

    useEffect(() => {
        const targets = Array.from(
            document.querySelectorAll(GLOBAL_REVEAL_SELECTOR)
        );
        if (targets.length === 0) return;

        targets.forEach((el) => {
            el.classList.add("saas-reveal");
            const rect = el.getBoundingClientRect();
            if (rect.top < window.innerHeight * 0.92) {
                el.classList.add("saas-reveal-visible");
            }
        });

        if (!("IntersectionObserver" in window)) {
            targets.forEach((el) => el.classList.add("saas-reveal-visible"));
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("saas-reveal-visible");
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.1, rootMargin: "0px 0px -32px 0px" }
        );

        targets.forEach((el) => {
            if (!el.classList.contains("saas-reveal-visible")) {
                observer.observe(el);
            }
        });

        return () => observer.disconnect();
    }, [location.pathname]);

    return (
        <div key={location.pathname} className="saas-page-enter">
            {children}
        </div>
    );
}

export default function App() {

    if (!GOOGLE_CLIENT_ID) {
        return (
            <div style={{ padding: "30px", textAlign: "center" }}>
                Google Client ID is missing.
                Please check your Frontend .env file.
            </div>
        );
    }

    return (
        <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <BrowserRouter>
                <SaaSMotionShell>
                    <Routes>

                    {/* Home */}
                    <Route
                        path="/"
                        element={<HomePage />}
                    />

                    {/* About */}
                    <Route
                        path="/about"
                        element={<About />}
                    />

                    {/* Login */}
                    <Route
                        path="/login"
                        element={<Login />}
                    />

                    {/* Dashboard */}
                    <Route
                        path="/dashboard"
                        element={<Dashboard />}
                    />

                    {/* How It Works */}
                    <Route
                        path="/how-it-works"
                        element={<HowItWorksRoute />}
                    />

                    {/* Registration */}
                    <Route
                        path="/register"
                        element={<RegisterRoute />}
                    />

                    {/* Privacy Policy */}
                    <Route
                        path="/privacy-policy"
                        element={<PrivacyPolicy />}
                    />
                    <Route
                        path="/privacy"
                        element={<PrivacyPolicy />}
                    />

                    </Routes>
                </SaaSMotionShell>
            </BrowserRouter>
        </GoogleOAuthProvider>
    );
}
