
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import "./Login.css";

const API_BASE_URL = "http://127.0.0.1:8000/api/v1/applicants/";

function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");

    const navigate = useNavigate();

    // EMAIL AND PASSWORD LOGIN
    const handleLogin = async (e) => {
        e.preventDefault();
        setMessage("");

        const cleanEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            setMessage("Please enter a valid email address.");
            return;
        }

        if (!password) {
            setMessage("Please enter your password.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                `${API_BASE_URL}login/`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        email: cleanEmail,
                        password: password,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail ||
                    data.message ||
                    "Invalid email or password."
                );
            }

            if (!data.token) {
                throw new Error(
                    "Authentication token was not received."
                );
            }

            const firstName =
                data.user?.first_name ||
                data.first_name ||
                data.user?.name ||
                data.name ||
                cleanEmail.split("@")[0];

            sessionStorage.setItem("zaylopeToken", data.token);
            sessionStorage.setItem("zaylopeEmail", cleanEmail);
            sessionStorage.setItem("zaylopeUserName", firstName);

            navigate("/dashboard", { replace: true });

        } catch (error) {
            setMessage(
                error.message || "Unable to login. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    // GOOGLE LOGIN
    const handleGoogleSuccess = async (response) => {
        setMessage("");

        if (!response.credential) {
            setMessage("Unable to receive Google account details.");
            return;
        }

        setLoading(true);

        try {
            // Send Google's credential to Django for verification.
            const googleResponse = await fetch(
                `${API_BASE_URL}google-login/`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        credential: response.credential,
                    }),
                }
            );

            const data = await googleResponse.json();

            if (!googleResponse.ok) {
                throw new Error(
                    data.detail ||
                    data.message ||
                    "Google authentication failed."
                );
            }

            if (!data.token) {
                throw new Error(
                    "Authentication token was not received from the server."
                );
            }

            const googleEmail =
                data.user?.email ||
                data.email;

            if (!googleEmail) {
                throw new Error("Google email was not received.");
            }

            const firstName =
                data.user?.first_name ||
                data.first_name ||
                data.user?.name ||
                data.name ||
                googleEmail.split("@")[0];

            sessionStorage.setItem("zaylopeToken", data.token);
            sessionStorage.setItem("zaylopeEmail", googleEmail);
            sessionStorage.setItem("zaylopeUserName", firstName);

            navigate("/dashboard", { replace: true });

        } catch (error) {
            setMessage(
                error.message ||
                "Google login failed. Please try again."
            );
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

                {/* EMAIL AND PASSWORD LOGIN */}

                <form onSubmit={handleLogin}>

                    <label>Email Address</label>

                    <input
                        type="email"
                        name="email"
                        autoComplete="email"
                        placeholder="Enter your email address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />

                    <label>Password</label>

                    <div className="login-password-wrapper">

                        <input
                            type={showPassword ? "text" : "password"}
                            name="password"
                            autoComplete="current-password"
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />

                        <button
                            type="button"
                            className="login-password-toggle"
                            onClick={() =>
                                setShowPassword((previous) => !previous)
                            }
                        >
                            {showPassword ? "Hide" : "Show"}
                        </button>

                    </div>

                    {/* FORGOT PASSWORD */}

                    <div className="forgot-password-row">
                        <Link to="/forgot-password">
                            Forgot Password?
                        </Link>
                    </div>

                    <button
                        type="submit"
                        className="continue-btn"
                        disabled={loading}
                    >
                        {loading ? "Logging in..." : "Login"}
                    </button>

                </form>

                {/* OR DIVIDER */}

                <div className="login-or-divider">
                    <span></span>
                    <p>OR</p>
                    <span></span>
                </div>

                {/* GOOGLE LOGIN */}

                <div className="google-login-wrapper">

                    <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={() =>
                            setMessage(
                                "Google login was unsuccessful."
                            )
                        }
                        useOneTap={false}
                        auto_select={false}
                        text="continue_with"
                        shape="rectangular"
                        theme="outline"
                        width="100%"
                    />

                </div>

                {/* MESSAGE */}

                {message && (
                    <p
                        className="login-message"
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
