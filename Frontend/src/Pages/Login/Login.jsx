
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API from "../../Services/api";
import "./Login.css";

const OTP_REQUEST_TIMEOUT_MS = 15000;
const OTP_VERIFY_TIMEOUT_MS = 15000;

function Login() {
    const [email, setEmail] = useState("");
    const [otp, setOtp] = useState("");
    const [otpSent, setOtpSent] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [retryBlockedUntil, setRetryBlockedUntil] = useState(0);

    const navigate = useNavigate();
    const sendingOtpRef = useRef(false);
    const verifyingOtpRef = useRef(false);

    useEffect(() => {
        if (!retryBlockedUntil) {
            return undefined;
        }

        const timeout = window.setTimeout(
            () => setRetryBlockedUntil(0),
            Math.max(0, retryBlockedUntil - Date.now())
        );

        return () => window.clearTimeout(timeout);
    }, [retryBlockedUntil]);

    // SEND LOGIN OTP
    const handleSendOTP = async (e) => {
        e.preventDefault();
        if (sendingOtpRef.current || retryBlockedUntil > Date.now()) {
            return;
        }

        setMessage("");

        const cleanEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            setMessage("Please enter a valid email address.");
            return;
        }

        sendingOtpRef.current = true;
        setLoading(true);

        try {
            await API.post("/applicants/login/otp/request/", {
                email: cleanEmail,
            }, {
                timeout: OTP_REQUEST_TIMEOUT_MS,
            });

            setEmail(cleanEmail);
            setOtpSent(true);
            setMessage("OTP sent successfully to your email.");

        } catch (error) {
            if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
                setMessage(
                    "The OTP request timed out. Check your connection before requesting another code."
                );
            } else if (error.code === "API_BASE_URL_MISSING") {
                setMessage(error.message);
            } else if (error.response) {
                const serverMessage =
                    error.response.data?.error ||
                    error.response.data?.message;

                setMessage(
                    serverMessage ||
                    "Unable to send OTP. Please try again."
                );

                if (error.response.status === 429) {
                    const retryAfter =
                        error.response.headers?.["retry-after"];
                    let retryDelayMs = Number(retryAfter) * 1000;

                    if (!Number.isFinite(retryDelayMs) || retryDelayMs <= 0) {
                        const retryAt = Date.parse(retryAfter);
                        retryDelayMs = Number.isFinite(retryAt)
                            ? retryAt - Date.now()
                            : 0;
                    }

                    if (!Number.isFinite(retryDelayMs) || retryDelayMs <= 0) {
                        const waitMatch = serverMessage?.match(
                            /\bwait\s+(\d+)\s+seconds?\b/i
                        );
                        retryDelayMs = waitMatch
                            ? Number(waitMatch[1]) * 1000
                            : 0;
                    }

                    if (retryDelayMs > 0) {
                        setRetryBlockedUntil(Date.now() + retryDelayMs);
                    }
                }
            } else {
                setMessage(
                    "Unable to connect to the server. Please check your connection and try again."
                );
            }
        } finally {
            sendingOtpRef.current = false;
            setLoading(false);
        }
    };

    // VERIFY LOGIN OTP
    const handleVerifyOTP = async (e) => {
        e.preventDefault();
        if (verifyingOtpRef.current) {
            return;
        }
        setMessage("");

        if (!/^\d{6}$/.test(otp)) {
            setMessage("Enter the six-digit numeric OTP sent to your email.");
            return;
        }

        verifyingOtpRef.current = true;
        setLoading(true);

        try {
            const { data } = await API.post("/applicants/login/otp/verify/", {
                email: email.trim().toLowerCase(),
                otp,
            }, {
                timeout: OTP_VERIFY_TIMEOUT_MS,
            });

            if (!data?.token) {
                setMessage("The login response did not include an authentication token. Please try again.");
                return;
            }

            const firstName = data.user?.first_name?.trim() || "";
            const loginEmail = (
                data.user?.email ||
                data.email ||
                email
            ).trim().toLowerCase();

            sessionStorage.setItem("zaylopeToken", data.token);
            sessionStorage.setItem("zaylopeEmail", loginEmail);
            sessionStorage.setItem("zaylopeUserName", firstName);

            navigate("/affiliate/dashboard", { replace: true });

        } catch (error) {
            if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
                setMessage("OTP verification timed out. Check your connection and try again.");
            } else if (error.code === "API_BASE_URL_MISSING") {
                setMessage(error.message);
            } else if (error.response) {
                setMessage(
                    error.response.data?.error ||
                    error.response.data?.message ||
                    `OTP verification failed (HTTP ${error.response.status}).`
                );
            } else {
                setMessage("Unable to reach the server. Check your connection and try again.");
            }
        } finally {
            verifyingOtpRef.current = false;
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
                                onChange={(e) => {
                                    e.currentTarget.setCustomValidity("");
                                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                                }}
                                onInvalid={(e) =>
                                    e.currentTarget.setCustomValidity(
                                        "Enter the six-digit numeric OTP sent to your email."
                                    )
                                }
                                inputMode="numeric"
                                pattern="[0-9]{6}"
                                maxLength={6}
                                autoComplete="one-time-code"
                                disabled={loading}
                                required
                            />
                        </>
                    )}

                    <button
                        type="submit"
                        className="continue-btn"
                        disabled={loading || retryBlockedUntil > 0}
                    >
                        {loading
                            ? otpSent ? "Please wait..." : "Sending OTP..."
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
                    Terms of Service and{" "}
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
