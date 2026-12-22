import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    KeyRound,
    Mail,
    ShieldCheck,
} from "lucide-react";

import API, { getApiErrorMessage } from "../../Services/api";
import BrandLogo from "../../Components/BrandLogo/BrandLogo";

import "../ResetPassword/ResetPassword.css";

function ForgotPassword() {
    const location = useLocation();

    const [email, setEmail] = useState(
        location.state?.email || ""
    );

    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (loading) return;

        setError("");
        setSubmitted(false);

        const cleanEmail = email.trim().toLowerCase();

        if (!cleanEmail) {
            setError("Please enter your email address.");
            return;
        }

        setEmail(cleanEmail);
        setLoading(true);

        try {
            await API.post("applicants/forgot-password/", {
                email: cleanEmail,
            });

            setSubmitted(true);
        } catch (err) {
            setError(
                getApiErrorMessage(
                    err,
                    "Unable to request a reset link. Please try again."
                )
            );
        } finally {
            setLoading(false);
        }
    };

    const handleRequestAnotherLink = () => {
        setSubmitted(false);
        setError("");
    };

    return (
        <div className="zp-reset-page">
            <div className="zp-reset-ambient" aria-hidden="true">
                <span className="zp-ambient-orb zp-orb-1" />
                <span className="zp-ambient-orb zp-orb-2" />
            </div>

            <div className="zp-reset-shell">
                <aside className="zp-reset-showcase" aria-hidden="true">
                    <div className="zp-showcase-brand">
                        <span className="zp-showcase-badge">Account Recovery</span>
                    </div>

                    <div className="zp-showcase-copy">
                        <div className="zp-showcase-emblem">
                            <KeyRound size={26} />
                        </div>
                        <h2>Quick, secure access back to your account.</h2>
                        <p>
                            We send a one-time encrypted link directly to your
                            registered email so only you can reset your password.
                        </p>
                    </div>

                    <ol className="zp-showcase-steps">
                        <li className={!submitted ? "is-active" : "is-done"}>
                            <span>1</span>
                            <div>
                                <strong>Enter your email</strong>
                                <small>Use your registered ZayloPe address</small>
                            </div>
                        </li>
                        <li className={submitted ? "is-active" : ""}>
                            <span>2</span>
                            <div>
                                <strong>Open the reset link</strong>
                                <small>Delivered securely, expires in 30 minutes</small>
                            </div>
                        </li>
                        <li>
                            <span>3</span>
                            <div>
                                <strong>Create a new password</strong>
                                <small>Sign right back in with full protection</small>
                            </div>
                        </li>
                    </ol>

                    <div className="zp-showcase-trust">
                        <ShieldCheck size={16} />
                        <span>Protected by ZayloPe Account Security</span>
                    </div>
                </aside>

                <main className="zp-reset-card">
                    <div className="zp-reset-topbar">
                        <BrandLogo className="zp-reset-logo" />
                        <Link to="/login" className="zp-reset-back">
                            <ArrowLeft size={15} />
                            <span>Back to Login</span>
                        </Link>
                    </div>

                    <div className={`zp-reset-icon${submitted ? " is-success" : ""}`}>
                        {submitted ? <CheckCircle2 size={28} /> : <Mail size={26} />}
                    </div>

                    {submitted ? (
                        <div className="zp-reset-panel">
                            <span className="zp-reset-eyebrow is-success">Email Sent</span>
                            <h1>Check Your Inbox</h1>

                            <p className="zp-reset-description">
                                If an eligible account exists for{" "}
                                <strong>{email}</strong>, you will receive a
                                password reset link shortly.
                            </p>

                            <div className="zp-reset-note" role="status">
                                Check both your inbox and spam folder. For your
                                security, the link expires in <strong>30 minutes</strong>.
                            </div>

                            <button
                                type="button"
                                className="zp-reset-submit"
                                onClick={handleRequestAnotherLink}
                            >
                                <span>Request Another Link</span>
                                <ArrowRight size={18} />
                            </button>

                            <p className="zp-reset-footer-hint">
                                Remembered your password?{" "}
                                <Link to="/login">Sign in</Link>
                            </p>
                        </div>
                    ) : (
                        <div className="zp-reset-panel">
                            <span className="zp-reset-eyebrow">Password Reset</span>
                            <h1>Forgot Password?</h1>

                            <p className="zp-reset-description">
                                Enter your registered email address and we’ll
                                send you a secure link to reset your password.
                            </p>

                            <form onSubmit={handleSubmit}>
                                <label htmlFor="forgot-email">
                                    Email Address
                                </label>

                                <div className="zp-reset-input-wrap">
                                    <Mail
                                        size={18}
                                        className="zp-reset-input-icon"
                                        aria-hidden="true"
                                    />
                                    <input
                                        id="forgot-email"
                                        type="email"
                                        autoComplete="email"
                                        placeholder="you@example.com"
                                        value={email}
                                        onChange={(e) => {
                                            setEmail(e.target.value);
                                            setError("");
                                        }}
                                        disabled={loading}
                                        aria-invalid={Boolean(error)}
                                        aria-describedby={
                                            error ? "forgot-email-error" : undefined
                                        }
                                        required
                                    />
                                </div>

                                {error && (
                                    <p
                                        id="forgot-email-error"
                                        className="zp-reset-error"
                                        role="alert"
                                    >
                                        {error}
                                    </p>
                                )}

                                <button
                                    type="submit"
                                    className="zp-reset-submit"
                                    disabled={loading}
                                >
                                    <span>
                                        {loading ? "Sending Link..." : "Send Reset Link"}
                                    </span>
                                    {!loading && <ArrowRight size={18} />}
                                </button>
                            </form>

                            <p className="zp-reset-footer-hint">
                                Remembered your password?{" "}
                                <Link to="/login">Sign in</Link>
                            </p>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}

export default ForgotPassword;
