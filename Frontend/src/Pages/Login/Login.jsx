import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";

import GoogleSignInButton from "../../Components/GoogleSignIn/GoogleSignInButton";
import API, {
    getApiErrorMessage,
    warmUpBackend,
} from "../../Services/api";
import BrandLogo from "../../Components/BrandLogo/BrandLogo";
import { authSession } from "../../auth/session.js";
import { safeReturnPath } from "../../auth/contract.js";
import "./Login.css";
import { markIntroductionLogin } from "../Dashboard/utils/onboarding";

function Login() {
    const [email, setEmail] = useState("");
    const [otp, setOtp] = useState("");
    const [password, setPassword] = useState("");

    const [loginMethod, setLoginMethod] = useState("otp");
    const [otpSent, setOtpSent] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    const [message, setMessage] = useState(() =>
        authSession.getLogoutNotice()
            ? "Signed out on this device. Server revocation could not be confirmed."
            : ""
    );

    const [messageType, setMessageType] = useState("error");

    const navigate = useNavigate();
    const location = useLocation();

    const showMessage = (text, type = "error") => {
        setMessage(text);
        setMessageType(text ? type : "error");
    };

    useEffect(() => {
        authSession.clearLogoutNotice();
        warmUpBackend();
    }, []);

    const completeAuthSession = async (data, fallbackEmail = "") => {
        const state = await authSession.signIn(
            data,
            fallbackEmail,
            () => markIntroductionLogin(sessionStorage)
        );

        if (state.status === "AUTHENTICATED") {
            navigate(
                safeReturnPath(location.state?.returnTo),
                { replace: true }
            );
        }
    };

    const validateEmail = () => {
        const cleanEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            showMessage("Please enter a valid email address.");
            return null;
        }

        return cleanEmail;
    };

    const handleMethodChange = (method) => {
        if (loading) return;

        setLoginMethod(method);
        setOtpSent(false);
        setOtp("");
        setPassword("");
        setShowPassword(false);
        showMessage("");
    };

    // PASSWORD LOGIN
    const handlePasswordLogin = async (e) => {
        e.preventDefault();
        showMessage("");

        const cleanEmail = validateEmail();
        if (!cleanEmail) return;

        if (!password.trim()) {
            showMessage("Please enter your password.");
            return;
        }

        setLoading(true);

        try {
            const response = await API.post(
                "applicants/login/password/",
                {
                    email: cleanEmail,
                    password,
                }
            );

            await completeAuthSession(response.data, cleanEmail);
        } catch (error) {
            showMessage(
                getApiErrorMessage(
                    error,
                    "Password login failed. Please check your email and password."
                )
            );
        } finally {
            setLoading(false);
        }
    };

    // SEND LOGIN OTP
    const handleSendOTP = async (e) => {
        e.preventDefault();
        showMessage("");

        const cleanEmail = validateEmail();
        if (!cleanEmail) return;

        setLoading(true);

        try {
            await API.post("applicants/login/otp/request/", {
                email: cleanEmail,
            });

            setEmail(cleanEmail);
            setOtpSent(true);

            showMessage(
                "OTP sent successfully to your email.",
                "success"
            );
        } catch (error) {
            showMessage(
                getApiErrorMessage(error, "Unable to send OTP.")
            );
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

        if (otp.trim().length !== 6) {
            showMessage("Please enter the complete 6-digit OTP.");
            return;
        }

        setLoading(true);

        try {
            const cleanEmail = email.trim().toLowerCase();

            const response = await API.post(
                "applicants/login/otp/verify/",
                {
                    email: cleanEmail,
                    otp: otp.trim(),
                }
            );

            await completeAuthSession(response.data, cleanEmail);
        } catch (error) {
            showMessage(
                getApiErrorMessage(
                    error,
                    "OTP verification failed."
                )
            );
        } finally {
            setLoading(false);
        }
    };

    // GOOGLE LOGIN
    const handleGoogleSuccess = async (credentialResponse) => {
        const credential = credentialResponse?.credential;

        if (!credential) {
            showMessage(
                "Google sign-in did not return a credential token."
            );
            return;
        }

        showMessage("");
        setLoading(true);

        try {
            const response = await API.post(
                "applicants/login/google/",
                { credential }
            );

            await completeAuthSession(response.data);
        } catch (error) {
            const data = error.response?.data;

            if (
                error.response?.status === 404 &&
                data?.needs_registration
            ) {
                navigate("/register", {
                    replace: true,
                    state: {
                        googleProfile: {
                            full_name: String(data.name || "").trim(),
                            email: String(data.email || "")
                                .trim()
                                .toLowerCase(),
                        },
                    },
                });

                return;
            }

            showMessage(
                getApiErrorMessage(
                    error,
                    "Google login failed. Please try again."
                )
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

                        <span className="auth-badge-pill">
                            Partner Rewards Platform
                        </span>

                        <h1 className="auth-showcase-title">
                            Turn every share into{" "}
                            <span>instant rewards.</span>
                        </h1>

                        <p className="auth-showcase-copy">
                            Access your dashboard, track live conversions,
                            and withdraw commissions from 100+ leading brands.
                        </p>
                    </div>

                    <div className="auth-showcase-visual" aria-hidden="true">
                        <div className="auth-visual-head">
                            <span className="auth-visual-live">
                                <i className="auth-live-dot" />
                                Partner Overview
                            </span>
                            <span className="auth-visual-chip">100+ Brands</span>
                        </div>

                        <div className="auth-visual-bars">
                            <span style={{ "--bar-h": "34%", "--bar-d": "0s" }} />
                            <span style={{ "--bar-h": "52%", "--bar-d": "0.18s" }} />
                            <span style={{ "--bar-h": "44%", "--bar-d": "0.36s" }} />
                            <span style={{ "--bar-h": "68%", "--bar-d": "0.54s" }} />
                            <span style={{ "--bar-h": "58%", "--bar-d": "0.72s" }} />
                            <span style={{ "--bar-h": "82%", "--bar-d": "0.9s" }} />
                            <span style={{ "--bar-h": "96%", "--bar-d": "1.08s" }} />
                        </div>

                        <div className="auth-visual-flow">
                            <div>
                                <strong>Share</strong>
                                <span>1-Tap Links</span>
                            </div>
                            <i className="auth-flow-sep" />
                            <div>
                                <strong>Track</strong>
                                <span>Live Clicks</span>
                            </div>
                            <i className="auth-flow-sep" />
                            <div>
                                <strong>Earn</strong>
                                <span>Fast Payouts</span>
                            </div>
                        </div>
                    </div>

                    <div className="auth-showcase-perks">
                        <div className="auth-perk-card">
                            <span
                                className="auth-perk-dot"
                                aria-hidden="true"
                            />
                            <div>
                                <strong>Flexible Login Options</strong>
                                <span>
                                    Sign in securely using password or email OTP
                                </span>
                            </div>
                        </div>

                        <div className="auth-perk-card">
                            <span
                                className="auth-perk-dot"
                                aria-hidden="true"
                            />
                            <div>
                                <strong>Real-Time Tracking</strong>
                                <span>
                                    Monitor clicks &amp; earnings live
                                </span>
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
                        <span className="back-arrow" aria-hidden="true">
                            ←
                        </span>{" "}
                        Back to Home
                    </button>

                    <h2>Welcome back</h2>

                    <p className="auth-subtitle">
                        Sign in to your ZayloPe account to continue
                    </p>

                    {/* LOGIN METHOD SELECTOR */}
                    <div className="login-method-selector">
                        <button
                            type="button"
                            className={`login-method-btn ${
                                loginMethod === "otp" ? "active" : ""
                            }`}
                            onClick={() => handleMethodChange("otp")}
                            disabled={loading}
                            aria-pressed={loginMethod === "otp"}
                        >
                            Email + OTP
                        </button>

                        <button
                            type="button"
                            className={`login-method-btn ${
                                loginMethod === "password" ? "active" : ""
                            }`}
                            onClick={() => handleMethodChange("password")}
                            disabled={loading}
                            aria-pressed={loginMethod === "password"}
                        >
                            Email + Password
                        </button>
                    </div>

                    {/* LOGIN FORM */}
                    <form
                        onSubmit={
                            loginMethod === "password"
                                ? handlePasswordLogin
                                : otpSent
                                    ? handleVerifyOTP
                                    : handleSendOTP
                        }
                    >
                        {/* EMAIL ADDRESS */}
                        <label htmlFor="login-email">
                            Email Address
                        </label>

                        <input
                            id="login-email"
                            type="email"
                            name="email"
                            autoComplete="email"
                            placeholder="Enter your email address"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            disabled={
                                (loginMethod === "otp" && otpSent) ||
                                loading
                            }
                            required
                        />

                        {/* PASSWORD LOGIN */}
                        {loginMethod === "password" && (
                            <>
                                <label htmlFor="login-password">
                                    Password
                                </label>

                                <div className="login-password-wrapper">
                                    <input
                                        id="login-password"
                                        type={
                                            showPassword
                                                ? "text"
                                                : "password"
                                        }
                                        name="password"
                                        autoComplete="current-password"
                                        placeholder="Enter your password"
                                        value={password}
                                        onChange={(e) =>
                                            setPassword(e.target.value)
                                        }
                                        disabled={loading}
                                        required
                                    />

                                    <button
                                        type="button"
                                        className="login-password-toggle"
                                        onClick={() =>
                                            setShowPassword(
                                                (previous) => !previous
                                            )
                                        }
                                        disabled={loading}
                                        aria-label={
                                            showPassword
                                                ? "Hide password"
                                                : "Show password"
                                        }
                                        aria-pressed={showPassword}
                                    >
                                        {showPassword ? (
                                            <EyeOff size={19} />
                                        ) : (
                                            <Eye size={19} />
                                        )}

                                        <span>
                                            {showPassword ? "Hide" : "Show"}
                                        </span>
                                    </button>
                                </div>
                            </>
                        )}

                        {/* OTP LOGIN */}
                        {loginMethod === "otp" && otpSent && (
                            <>
                                <label htmlFor="login-otp">
                                    Enter OTP
                                </label>

                                <input
                                    id="login-otp"
                                    className="otp-input"
                                    type="text"
                                    name="otp"
                                    placeholder="Enter the 6-digit OTP"
                                    value={otp}
                                    onChange={(e) =>
                                        setOtp(
                                            e.target.value
                                                .replace(/\D/g, "")
                                                .slice(0, 6)
                                        )
                                    }
                                    inputMode="numeric"
                                    maxLength={6}
                                    autoComplete="one-time-code"
                                    disabled={loading}
                                    required
                                />
                            </>
                        )}

                        {/* FORGOT PASSWORD */}
                        <div className="login-forgot-password-row">
                            <Link
                                to="/forgot-password"
                                state={{
                                    email: email.trim().toLowerCase(),
                                }}
                                className="login-forgot-password-link"
                            >
                                Forgot Password?
                            </Link>
                        </div>

                        {/* SUBMIT BUTTON */}
                        <button
                            type="submit"
                            className="continue-btn"
                            disabled={loading}
                        >
                            {loading ? (
                                <span className="z-btn-loading">
                                    <span
                                        className="z-inline-spinner"
                                        aria-hidden="true"
                                    />
                                    Please wait...
                                </span>
                            ) : loginMethod === "password" ? (
                                "Login with Password"
                            ) : otpSent ? (
                                "Verify OTP"
                            ) : (
                                "Send OTP"
                            )}
                        </button>

                        {/* CHANGE EMAIL */}
                        {loginMethod === "otp" && otpSent && (
                            <button
                                type="button"
                                className="login-back-btn"
                                disabled={loading}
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

                    {/* GOOGLE LOGIN DIVIDER */}
                    <div className="login-or-divider">
                        <span></span>
                        <p>OR</p>
                        <span></span>
                    </div>

                    {/* GOOGLE LOGIN */}
                    <div className="google-login-wrapper">
                        <GoogleSignInButton
                            onSuccess={handleGoogleSuccess}
                            onError={() =>
                                showMessage(
                                    "Google login was unsuccessful."
                                )
                            }
                            text="continue_with"
                            shape="pill"
                            size="large"
                            theme="outline"
                        />
                    </div>

                    {/* LOGIN MESSAGE */}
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

                    {/* FOOTER */}
                    <div className="auth-footer">
                        By continuing, you agree to ZAYLOPE's
                        <br />

                        <a href="#terms">
                            Terms of Service
                        </a>{" "}
                        and{" "}

                        <Link to="/privacy-policy">
                            Privacy Policy
                        </Link>.
                    </div>

                    <p className="auth-switch">
                        <span>Want to start earning?</span>{" "}

                        <Link
                            to="/register"
                            className="auth-switch-link"
                        >
                            Register Now{" "}
                            <span
                                className="switch-arrow"
                                aria-hidden="true"
                            >
                                →
                            </span>
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}

export default Login;