
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import BrandLogo from '../../Components/BrandLogo/BrandLogo';
import { clearAccountSessionState, prefetchAccountSession } from "../MyAccount/accountSessionStore";
import { clearEarningsSessionState, prefetchEarningsSession } from "../Dashboard/services/earningsSessionStore";
import "./Login.css";

const API_BASE_URL =
    "https://hypertest-venu.onrender.com/api/v1/applicants/";

function Login() {
    const [email, setEmail] = useState("");
    const [otp, setOtp] = useState("");
    const [otpSent, setOtpSent] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");

    const navigate = useNavigate();

    // SEND LOGIN OTP
    const handleSendOTP = async (e) => {
        e.preventDefault();
        setMessage("");

        const cleanEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            setMessage("Please enter a valid email address.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                `${API_BASE_URL}login/otp/request/`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        email: cleanEmail,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Unable to send OTP."
                );
            }

            setEmail(cleanEmail);
            setOtpSent(true);
            setMessage("OTP sent successfully to your email.");

        } catch (error) {
            setMessage(error.message);
        } finally {
            setLoading(false);
        }
    };

    // VERIFY LOGIN OTP
    const handleVerifyOTP = async (e) => {
        e.preventDefault();
        setMessage("");

        if (!otp.trim()) {
            setMessage("Please enter the OTP.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                `${API_BASE_URL}login/otp/verify/`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        email: email.trim().toLowerCase(),
                        otp: otp.trim(),
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "OTP verification failed."
                );
            }

            if (!data.token) {
                throw new Error("Authentication token was not received.");
            }

            const cleanEmail = email.trim().toLowerCase();
            const preferredName =
                data.user?.full_name?.trim() ||
                data.user?.name?.trim() ||
                data.user?.first_name?.trim() ||
                cleanEmail.split("@")[0];

            clearAccountSessionState();
            clearEarningsSessionState();
            sessionStorage.setItem("zaylopeToken", data.token);
            sessionStorage.setItem("zaylopeEmail", cleanEmail);
            sessionStorage.setItem("zaylopeUserName", preferredName);
            prefetchAccountSession({ token: data.token, email: cleanEmail });
            prefetchEarningsSession({ token: data.token, email: cleanEmail });

            navigate("/dashboard", { replace: true });

        } catch (error) {
            setMessage(error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="zaylope-auth-page">
            <div className="zaylope-auth-shell">
                {/* LEFT SHOWCASE PANEL */}
                <aside className="auth-showcase-panel">
                    <div className="auth-showcase-top">
                        <BrandLogo className="zaylope-auth-logo" />

                        <span className="auth-badge-pill">Partner Rewards Platform</span>

                        <h1 className="auth-showcase-title">
                            Turn every share into <span>instant rewards.</span>
                        </h1>

                        <p className="auth-showcase-copy">
                            Access your dashboard, track live conversions, and withdraw
                            commissions from 100+ leading brands.
                        </p>
                    </div>

                    <div className="auth-showcase-perks">
                        <div className="auth-perk-card">
                            <span className="auth-perk-dot" aria-hidden="true" />
                            <div>
                                <strong>Passwordless Email OTP</strong>
                                <span>Fast, secure 6-digit verification</span>
                            </div>
                        </div>

                        <div className="auth-perk-card">
                            <span className="auth-perk-dot" aria-hidden="true" />
                            <div>
                                <strong>Real-Time Tracking</strong>
                                <span>Monitor clicks &amp; earnings live</span>
                            </div>
                        </div>
                    </div>
                </aside>

                {/* RIGHT FORM PANEL */}
                <div className="zaylope-auth-card">

                    <button
                        type="button"
                        className="login-back-btn"
                        onClick={() => navigate("/")}
                    >
                        <span className="back-arrow" aria-hidden="true">←</span> Back to Home
                    </button>

                    <h2>Welcome back</h2>

                    <p className="auth-subtitle">Sign in to your ZayloPe account to continue</p>

                <form onSubmit={otpSent ? handleVerifyOTP : handleSendOTP}>

                    <label htmlFor="login-email">Email Address</label>

                    <input
                        id="login-email"
                        type="email"
                        name="email"
                        autoComplete="email"
                        placeholder="Enter your email address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={otpSent || loading}
                        required
                    />

                    {otpSent && (
                        <>
                            <label htmlFor="login-otp">Enter OTP</label>

                            <input
                                id="login-otp"
                                className="otp-input"
                                type="text"
                                name="otp"
                                placeholder="Enter the 6-digit OTP"
                                value={otp}
                                onChange={(e) =>
                                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                                }
                                inputMode="numeric"
                                maxLength={6}
                                autoComplete="one-time-code"
                                required
                            />
                        </>
                    )}

                    <button
                        type="submit"
                        className="continue-btn"
                        disabled={loading}
                    >
                        {loading ? (
                            <span className="z-btn-loading">
                                <span className="z-inline-spinner" aria-hidden="true" />
                                Please wait...
                            </span>
                        ) : otpSent ? (
                            "Verify OTP"
                        ) : (
                            "Send OTP"
                        )}
                    </button>

                    {otpSent && (
                        <button
                            type="button"
                            className="login-back-btn"
                            onClick={() => {
                                setOtpSent(false);
                                setOtp("");
                                setMessage("");
                            }}
                        >
                            Change Email Address
                        </button>
                    )}

                </form>

                <div className="login-or-divider">
                    <span></span>
                    <p>OR</p>
                    <span></span>
                </div>

                <div className="google-login-wrapper">
                    <GoogleLogin
                        onSuccess={() =>
                            setMessage(
                                "Google login is not connected to the backend yet. Please use Email OTP."
                            )
                        }
                        onError={() =>
                            setMessage("Google login was unsuccessful.")
                        }
                        useOneTap={false}
                        auto_select={false}
                        text="continue_with"
                        shape="pill"
                        size="large"
                        theme="outline"
                        width="100%"
                    />
                </div>

                {message && (
                    <p
                        className="login-message"
                        role="status"
                        aria-live="polite"
                    >
                        {message}
                    </p>
                )}

                <div className="auth-footer">
                    By continuing, you agree to ZAYLOPE's
                    <br />
                    <a href="#terms">Terms of Service</a> and{" "}
                    <Link to="/privacy-policy">Privacy Policy</Link>.
                </div>

                    <p className="auth-switch">
                        <span>Want to start earning?</span>{" "}
                        <Link to="/register" className="auth-switch-link">
                            Register Now <span className="switch-arrow" aria-hidden="true">→</span>
                        </Link>
                    </p>

                </div>
            </div>
        </div>
    );
}

export default Login;
