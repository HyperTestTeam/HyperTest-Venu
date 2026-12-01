
import "./App.css";

import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MotionProvider } from "./motion";

// Pages
import PublicLayout, { NotFound, PageLoading, RouteMetadata } from "./Components/PublicLayout/PublicLayout";
import ScrollManager from "./Components/PublicLayout/ScrollManager";
import Home from "./Pages/Home/Home";
import About from "./Pages/About/About";
import Login from "./Pages/Login/Login";
import Register from "./Pages/Register/Register";
import PrivacyPolicy from "./Pages/PrivacyPolicy/PrivacyPolicy";
import Howitworkspage from "./Pages/Howitworkspage/Howitworkspage";
import Membership from "./Pages/Membership/Membership";
import { lazy, Suspense } from "react";

const AffiliateLayout = lazy(() => import("./features/affiliate/layouts/AffiliateLayout"));
const AffiliatePage = lazy(() => import("./features/affiliate/pages/AffiliatePage"));

function HomePage() {
    return <Home />;
}

export default function App() {
    const routes = (
        <MotionProvider>
          <BrowserRouter>
            <RouteMetadata />
            <ScrollManager />
            <Routes>
                <Route element={<PublicLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/how-it-works" element={<Howitworkspage />} />
                    <Route path="/membership" element={<Membership />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                    <Route path="/privacy" element={<PrivacyPolicy />} />
                    <Route path="*" element={<NotFound />} />
                </Route>
                <Route path="/login" element={<Login />} />
                <Route path="/dashboard" element={<Navigate to="/affiliate/dashboard" replace />} />
                <Route path="/affiliate" element={<Suspense fallback={<PageLoading />}><AffiliateLayout /></Suspense>}>
                    <Route index element={<Navigate to="/affiliate/dashboard" replace />} />
                    <Route path="dashboard" element={<Suspense fallback={<PageLoading />}><AffiliatePage /></Suspense>} />
                    <Route path="*" element={<Suspense fallback={<PageLoading />}><AffiliatePage /></Suspense>} />
                </Route>
            </Routes>
          </BrowserRouter>
        </MotionProvider>
    );

    return routes;
}
