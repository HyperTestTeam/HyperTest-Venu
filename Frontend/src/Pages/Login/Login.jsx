
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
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

            const firstName =
                data.user?.first_name ||
                email.split("@")[0];

            sessionStorage.setItem("zaylopeToken", data.token);
            sessionStorage.setItem("zaylopeEmail", email);
            sessionStorage.setItem("zaylopeUserName", firstName);

            navigate("/dashboard", { replace: true });

        } catch (error) {
            setMessage(error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="zaylope-auth-page">

            <Link to="/" className="zaylope-auth-logo">
                ZAYLOPE
            </Link>

            <div className="zaylope-auth-card">

                <button
                    type="button"
                    className="login-back-btn"
                    onClick={() => navigate("/")}
                >
                    ← Back to Home
                </button>

                <h2>Welcome to ZAYLOPE</h2>

                <p>Login to your account to continue</p>

                <form onSubmit={otpSent ? handleVerifyOTP : handleSendOTP}>

                    <label>Email Address</label>

                    <input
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
                            <label>Enter OTP</label>

                            <input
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
                        {loading
                            ? "Please wait..."
                            : otpSent
                                ? "Verify OTP"
                                : "Send OTP"}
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
                        shape="rectangular"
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

                <p>
                    New to ZAYLOPE? <Link to="/register">Register</Link>
                </p>

            </div>
        </div>
    );
}

export default Login;
