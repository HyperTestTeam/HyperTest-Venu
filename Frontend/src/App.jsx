import "./App.css";
import { AuthProvider, AuthGate } from "./auth/AuthProvider";
import DashboardStartup from './auth/DashboardStartup';
import ZayloPeLoader from './Components/ZayloPeLoader';
import getRouteLoadingMessage from './Components/Loading/routeLoadingMessage';

import { Suspense, lazy, useEffect } from "react";
import {
    BrowserRouter,
    Routes,
    Route,
    useLocation,
} from "react-router-dom";
import ScrollToTop from "./Components/ScrollToTop";

// Pages
import Navbar from "./Components/Navbar/Navbar";
import Home from "./Pages/Home/Home";
import Footer from "./Components/Footer/Footer";

// Lazy-loaded pages
const HomeSections = lazy(() => import("./Pages/Home/HomeSections"));
const About = lazy(() => import("./Pages/About/About"));
const MembershipPage = lazy(() => import("./Pages/Membership/MembershipPage"));
const Login = lazy(() => import("./Pages/Login/Login"));

const ForgotPassword = lazy(() =>
    import("./Pages/ForgotPassword/ForgotPassword")
);

const ResetPassword = lazy(() =>
    import("./Pages/ResetPassword/ResetPassword")
);

const AffiliateDashboardLayout = lazy(() =>
    import("./Pages/Dashboard/layouts/AffiliateDashboardLayout")
);

const AffiliateDashboardPage = lazy(() =>
    import("./Pages/Dashboard/pages/AffiliateDashboardPage")
);

const DashboardPreviewLayout = lazy(() =>
    import("./Pages/Dashboard/layouts/DashboardPreviewLayout")
);

const Register = lazy(() => import("./Pages/Register/Register"));
const PrivacyPolicy = lazy(() =>
    import("./Pages/PrivacyPolicy/PrivacyPolicy")
);

const PublicAffiliateProductPage = lazy(() =>
    import("./Pages/Products/PublicAffiliateProductPage")
);

const HowItWorksPage = lazy(() =>
    import("./Pages/Howitworkspage/Howitworkspage")
);

// Google Client ID from Frontend/.env
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function HomePage() {
    return (
        <>
            <Navbar />
            <Home />
            <Suspense
                fallback={
                    <div style={{ minHeight: "40vh" }} aria-hidden="true" />
                }
            >
                <HomeSections />
            </Suspense>
            <Footer />
        </>
    );
}

function RouteLoadingFallback() {
    const location = useLocation();
    return <ZayloPeLoader scope="viewport" label={getRouteLoadingMessage(location.pathname)} />;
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
            <AuthGate>
                <Register />
            </AuthGate>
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

    const shellKey =
        location.pathname === "/dashboard" ||
        location.pathname.startsWith("/dashboard/")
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
            targets.forEach((el) =>
                el.classList.add("saas-reveal-visible")
            );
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
            <AuthProvider>
                <ScrollToTop />

                <SaaSMotionShell>
                    <Suspense fallback={<RouteLoadingFallback />}>
                    <Routes>
                            {import.meta.env.DEV && (
                                <Route
                                    path="/dashboard-preview/*"
                                    element={<DashboardPreviewLayout />}
                                >
                                    <Route
                                        path="*"
                                        element={<AffiliateDashboardPage />}
                                    />
                                </Route>
                            )}

                            {/* Home */}
                            <Route
                                path="/"
                                element={
                                    <AuthGate>
                                        <HomePage />
                                    </AuthGate>
                                }
                            />

                            {/* About */}
                            <Route
                                path="/about"
                                element={<About />}
                            />

                            {/* Login */}
                            <Route
                                path="/login"
                                element={
                                    <AuthGate>
                                        <Login />
                                    </AuthGate>
                                }
                            />

                            {/* Forgot Password - Public Route */}
                            <Route
                                path="/forgot-password"
                                element={<ForgotPassword />}
                            />

                            {/* Reset Password - Public Route */}
                            <Route
                                path="/reset-password"
                                element={<ResetPassword />}
                            />

                            {/* Dashboard */}
                            <Route
                                path="/dashboard/*"
                                element={
                                    <DashboardStartup>
                                        <AffiliateDashboardLayout />
                                    </DashboardStartup>
                                }
                            >
                                <Route
                                    path="*"
                                    element={<AffiliateDashboardPage />}
                                />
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

                            {/* Public Affiliate Product Destination */}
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
                    </Suspense>
                </SaaSMotionShell>
            </AuthProvider>
        </BrowserRouter>
    );

    return routes;
}
