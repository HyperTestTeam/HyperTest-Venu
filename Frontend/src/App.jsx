
import "./App.css";

import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import ScrollToTop from "./Components/ScrollToTop";

// Pages
import Navbar from "./Components/Navbar/Navbar";
import Home from "./Pages/Home/Home";
import HomeSections from "./Pages/Home/HomeSections";
import About from "./Pages/About/About";
import Dashboard from "./Pages/Dashboard/Dashboard";
import MembershipPage from "./Pages/Membership/MembershipPage";
import Login from "./Pages/Login/Login";
import AffiliateDashboardLayout from "./Pages/Dashboard/layouts/AffiliateDashboardLayout";
import AffiliateDashboardPage from "./Pages/Dashboard/pages/AffiliateDashboardPage";
import DashboardPreviewLayout from "./Pages/Dashboard/layouts/DashboardPreviewLayout";
import Register from "./Pages/Register/Register";
import PrivacyPolicy from "./Pages/PrivacyPolicy/PrivacyPolicy";
import PublicAffiliateProductPage from "./Pages/Products/PublicAffiliateProductPage";

// Home components
import HowItWorksPage from "./Pages/Howitworkspage/Howitworkspage";

import Footer from "./Components/Footer/Footer";

// Google Client ID from Frontend/.env
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function HomePage() {
    return (
        <>
            <Navbar />
            <Home />
            <HomeSections />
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

function MembershipRoute() {
    return (
        <>
            <Navbar />
            <MembershipPage />
            <Footer />
        </>
    );
}

function RegisterRoute() {
    return (
        <>
            <Navbar />
            <Register />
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
    const shellKey = location.pathname === "/dashboard" || location.pathname.startsWith("/dashboard/")
        ? "/dashboard"
        : location.pathname;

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
        <div key={shellKey} className="saas-page-enter">
            {children}
        </div>
    );
}

export default function App() {
    const isDashboardPreview =
        import.meta.env.DEV &&
        window.location.pathname.startsWith("/dashboard-preview");

    if (!GOOGLE_CLIENT_ID && !isDashboardPreview) {
        return (
            <div style={{ padding: "30px", textAlign: "center" }}>
                Google Client ID is missing.
                Please check your Frontend .env file.
            </div>
        );
    }

    const routes = (
        <BrowserRouter>
            <ScrollToTop />
                <SaaSMotionShell>
                    <Routes>

                    {import.meta.env.DEV && (
                        <Route
                            path="/dashboard-preview/*"
                            element={<DashboardPreviewLayout />}
                        >
                            <Route path="*" element={<AffiliateDashboardPage />} />
                        </Route>
                    )}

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
                        path="/dashboard/*"
                        element={<AffiliateDashboardLayout />}
                    >
                        <Route path="*" element={<AffiliateDashboardPage />} />
                    </Route>

                    {/* How It Works */}
                    <Route
                        path="/how-it-works"
                        element={<HowItWorksRoute />}
                    />

                    {/* Registration */}
                    <Route
                        path="/membership"
                        element={<MembershipRoute />}
                    />
                    <Route
                        path="/register"
                        element={<RegisterRoute />}
                    />

                    {/* Public Affiliate Product Destination (Demo / Redirect) */}
                    <Route
                        path="/r/:membershipId/:uniqueId"
                        element={<PublicAffiliateProductPage />}
                    />
                      <Route
                        path="/r/:membershipId/:productId/:uniqueId"
                        element={<PublicAffiliateProductPage />}
                      />
                    <Route
                        path="/r/:uniqueId"
                        element={<PublicAffiliateProductPage />}
                    />
                    <Route
                        path="/p/:uniqueId"
                        element={<PublicAffiliateProductPage />}
                    />
                    <Route
                        path="/demo/product"
                        element={<PublicAffiliateProductPage />}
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
    );

    return routes;
}
