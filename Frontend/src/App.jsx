
import "./App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";

import Navbar from "./Components/Navbar/Navbar";
import Home from "./Pages/Home/Home";
import About from "./Pages/About/About";
import Login from "./Pages/Login/Login";
import Dashboard from "./Pages/Dashboard/Dashboard";

import HowItWorks from "./Pages/Home/Howitworks/Howitworks";
import HowItWorksPage from "./Pages/Howitworkspage/Howitworkspage";

import EarningsCalculator from "./Components/EarningsCalculator/EarningsCalculator";
import Howtoearn from "./Components/Howtoearn/Howtoearn";
import OurPartners from "./Components/OurPartners/OurPartners";
import SuccessStories from "./Components/SuccessStories/SuccessStories";
import Footer from "./Components/Footer/Footer";
import Register from "./Pages/Register/Register";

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
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/about" element={<About />} />
                <Route path="/login" element={<Login />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/how-it-works" element={<HowItWorksRoute />} />
                <Route path="/register" element={<RegisterRoute />} />
            </Routes>
        </BrowserRouter>
    );
}
