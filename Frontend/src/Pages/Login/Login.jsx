
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import GoogleSignInButton from "../../Components/GoogleSignIn/GoogleSignInButton";
import API, { getApiErrorMessage, warmUpBackend } from "../../Services/api";
import BrandLogo from '../../Components/BrandLogo/BrandLogo';
import { authSession } from '../../auth/session.js';
import { safeReturnPath } from '../../auth/contract.js';
import { useLocation } from 'react-router-dom';
import "./Login.css";
import { markIntroductionLogin } from "../Dashboard/utils/onboarding";

function Login() {
    const [email, setEmail] = useState("");
    const [otp, setOtp] = useState("");
    const [otpSent, setOtpSent] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState(() => authSession.getLogoutNotice() ? 'Signed out on this device. Server revocation could not be confirmed.' : '');
    const [messageType, setMessageType] = useState("error");

    const showMessage = (text, type = "error") => {
        setMessage(text);
        setMessageType(text ? type : "error");
    };

    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => {
        authSession.clearLogoutNotice();
        warmUpBackend();
    }, []);

    const completeAuthSession = async (data, fallbackEmail = "") => {
        const state = await authSession.signIn(data, fallbackEmail);
        if (state.status === 'AUTHENTICATED') {
            markIntroductionLogin(sessionStorage);
            navigate(safeReturnPath(location.state?.returnTo), { replace: true });
        }
    };

    // SEND LOGIN OTP
    const handleSendOTP = async (e) => {
        e.preventDefault();
        showMessage("");

        const cleanEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            showMessage("Please enter a valid email address.");
            return;
        }

        setLoading(true);

        try {
            await API.post("applicants/login/otp/request/", {
                email: cleanEmail,
            });

            setEmail(cleanEmail);
            setOtpSent(true);
            showMessage("OTP sent successfully to your email.", "success");

        } catch (error) {
            showMessage(getApiErrorMessage(error, "Unable to send OTP."));
        } finally {
            setLoading(false);
        }
    };

    // VERIFY LOGIN OTP
    const handleVerifyOTP = async (e) => {
        e.preventDefault();
        showMessage("");

        if (!otp.trim()) {
            showMessage("Please enter the OTP.");
            return;
        }

        setLoading(true);

        try {
            const cleanEmail = email.trim().toLowerCase();
            const response = await API.post("applicants/login/otp/verify/", {
                email: cleanEmail,
                otp: otp.trim(),
            });

            await completeAuthSession(response.data, cleanEmail);

        } catch (error) {
            showMessage(getApiErrorMessage(error, "OTP verification failed."));
        } finally {
            setLoading(false);
        }
    };

    // GOOGLE LOGIN
    const handleGoogleSuccess = async (credentialResponse) => {
        const credential = credentialResponse?.credential;
        if (!credential) {
            showMessage("Google sign-in did not return a credential token.");
            return;
        }

        showMessage("");
        setLoading(true);

        try {
            const response = await API.post("applicants/login/google/", {
                credential,
            });
            await completeAuthSession(response.data);
        } catch (error) {
            const data = error.response?.data;
            if (error.response?.status === 404 && data?.needs_registration) {
                navigate("/register", {
                    replace: true,
                    state: {
                        googleProfile: {
                            full_name: String(data.name || "").trim(),
                            email: String(data.email || "").trim().toLowerCase(),
                        },
                    },
                });
                return;
            }

            setMessage(
                getApiErrorMessage(error, "Google login failed. Please try again.")
            );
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
                                    showMessage("");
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
                        <GoogleSignInButton
                            onSuccess={handleGoogleSuccess}
                            onError={() =>
                                showMessage("Google login was unsuccessful.")
                            }
                            text="continue_with"
                            shape="pill"
                            size="large"
                            theme="outline"
                        />
                    </div>

                    {message && (
                        <p
                            className={`login-message ${
                                messageType === "success"
                                    ? "login-message-success"
                                    : "login-message-error"
                            }`}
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
