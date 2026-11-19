
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import "./Login.css";

function getFirstName(data, email) {
    const backendName =
        data?.user?.first_name ||
        data?.first_name ||
        data?.user?.name ||
        data?.name;

    if (backendName && String(backendName).trim()) {
        return String(backendName).trim().split(/\s+/)[0];
    }

    const emailName = email?.split("@")[0]?.split(/[._-]/)[0] || "User";

    return emailName.charAt(0).toUpperCase() + emailName.slice(1);
}

function saveLoginDetails(data, email) {
    if (!data.token) {
        throw new Error("Login token was not received from the server.");
    }

    const normalizedEmail = (email || "").trim().toLowerCase();
    const firstName = getFirstName(data, normalizedEmail);

    sessionStorage.setItem("zaylopeToken", data.token);
    sessionStorage.setItem("zaylopeEmail", normalizedEmail);
    sessionStorage.setItem("zaylopeUserName", firstName);
}

function getGoogleEmail(credential) {
    try {
        const payload = credential.split(".")[1];
        const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
        const decoded = JSON.parse(atob(base64));

        return decoded.email || "";
    } catch {
        return "";
    }
}

function Login() {
    const [contact, setContact] = useState("");
    const [otp, setOtp] = useState("");
    const [otpSent, setOtpSent] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");

    const navigate = useNavigate();

    // EMAIL OTP LOGIN
    const handleContinue = async (e) => {
        e.preventDefault();
        setMessage("");

        const email = contact.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setMessage("Please enter a valid email address.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                "http://localhost:5000/api/auth/send-otp",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ email })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Unable to send OTP.");
            }

            setOtpSent(true);
            setOtp("");
            setMessage("OTP sent successfully! Check your email.");

        } catch (error) {
            setMessage(error.message || "Unable to send OTP.");
        } finally {
            setLoading(false);
        }
    };

    // VERIFY EMAIL OTP
    const handleVerifyOTP = async (e) => {
        e.preventDefault();
        setMessage("");

        if (!/^\d{6}$/.test(otp)) {
            setMessage("Please enter the 6-digit OTP.");
            return;
        }

        setLoading(true);

        try {
            const email = contact.trim().toLowerCase();

            const response = await fetch(
                "http://localhost:5000/api/auth/verify-otp",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        email,
                        otp
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "OTP verification failed.");
            }

            // SAVE TOKEN, EMAIL AND FIRST NAME
            saveLoginDetails(data, email);

            // OPEN DASHBOARD
            navigate("/dashboard", { replace: true });

        } catch (error) {
            setMessage(error.message || "Incorrect OTP.");
        } finally {
            setLoading(false);
        }
    };

    // GOOGLE LOGIN
    const handleGoogleSuccess = async (credentialResponse) => {
        setMessage("");

        if (!credentialResponse.credential) {
            setMessage("Google login did not provide a valid credential.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                "http://localhost:5000/api/auth/google",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        credential: credentialResponse.credential
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Google login failed.");
            }

            // Get email from backend response or Google credential.
            const googleEmail =
                data.user?.email ||
                data.email ||
                getGoogleEmail(credentialResponse.credential);

            if (!googleEmail) {
                throw new Error("Google account email was not received.");
            }

            // SAVE TOKEN, EMAIL AND FIRST NAME
            saveLoginDetails(data, googleEmail);

            // OPEN DASHBOARD
            navigate("/dashboard", { replace: true });

        } catch (error) {
            setMessage(error.message || "Google login failed.");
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

                <p>Login or create an account to continue</p>

                {!otpSent ? (
                    <>
                        <form onSubmit={handleContinue}>

                            <label>Email/Phone Number</label>

                            <input
                                type="email"
                                name="email"
                                autoComplete="email"
                                placeholder="Email/Phone Number"
                                value={contact}
                                onChange={(e) => setContact(e.target.value)}
                                required
                            />

                            <button
                                type="submit"
                                className="continue-btn"
                                disabled={loading}
                            >
                                {loading ? "Sending OTP..." : "Continue with Email"}
                            </button>

                        </form>

                        <div className="login-or-divider">
                            <span></span>
                            <p>OR</p>
                            <span></span>
                        </div>

                        <div className="google-login-wrapper">
                            <GoogleLogin
                                onSuccess={handleGoogleSuccess}
                                onError={() => {
                                    setMessage("Google login was unsuccessful.");
                                }}
                                useOneTap={false}
                                text="continue_with"
                                shape="rectangular"
                                width="100%"
                            />
                        </div>
                    </>
                ) : (
                    <form onSubmit={handleVerifyOTP}>

                        <label>Enter 6-Digit OTP</label>

                        <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength="6"
                            placeholder="Enter OTP sent to your email"
                            value={otp}
                            onChange={(e) =>
                                setOtp(e.target.value.replace(/\D/g, ""))
                            }
                            required
                        />

                        <button
                            type="submit"
                            className="continue-btn"
                            disabled={loading}
                        >
                            {loading ? "Verifying..." : "Verify OTP"}
                        </button>

                        <button
                            type="button"
                            className="continue-email"
                            disabled={loading}
                            onClick={handleContinue}
                        >
                            Resend OTP
                        </button>

                    </form>
                )}

                {message && (
                    <p role="status" aria-live="polite">
                        {message}
                    </p>
                )}

                <div className="auth-footer">
                    By continuing, you agree to ZAYLOPE's
                    <br />
                    <a href="#terms">Terms of Service</a> and{" "}
                    <a href="#privacy">Privacy Policy</a>.
                </div>

            </div>
        </div>
    );
}

export default Login;
