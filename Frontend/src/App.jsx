
import "./App.css";

import { BrowserRouter, Routes, Route } from "react-router-dom";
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

function HomePage() {
    return (
        <>
            <Navbar />
            <Home />
            <HowItWorks />
            <EarningsCalculator />
            <Howtoearn />
            <OurPartners />
            <SuccessStories />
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
            </BrowserRouter>
        </GoogleOAuthProvider>
    );
}
