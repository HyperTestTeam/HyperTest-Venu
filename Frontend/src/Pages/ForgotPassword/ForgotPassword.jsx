import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Mail, ArrowLeft } from "lucide-react";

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
            <div className="zp-reset-card">
                <BrandLogo className="zp-reset-logo" />

                <Link to="/login" className="zp-reset-back">
                    <ArrowLeft size={17} />
                    Back to Login
                </Link>

                <div className="zp-reset-icon">
                    <Mail size={26} />
                </div>

                <h1>Forgot Password?</h1>

                {submitted ? (
                    <>
                        <p className="zp-reset-description">
                            If an eligible account exists for{" "}
                            <strong>{email}</strong>, you will
                            receive a password reset link.
                        </p>

                        <p className="zp-reset-note">
                            Check your inbox and spam folder.
                            The link expires in 30 minutes.
                        </p>

                        <button
                            type="button"
                            className="zp-reset-submit"
                            onClick={handleRequestAnotherLink}
                        >
                            Request Another Link
                        </button>
                    </>
                ) : (
                    <>
                        <p className="zp-reset-description">
                            Enter your registered email address
                            to receive a password reset link.
                        </p>

                        <form onSubmit={handleSubmit}>
                            <label htmlFor="forgot-email">
                                Email Address
                            </label>

                            <input
                                id="forgot-email"
                                type="email"
                                autoComplete="email"
                                placeholder="Enter your email address"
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
                                {loading
                                    ? "Sending..."
                                    : "Send Reset Link"}
                            </button>
                        </form>
                    </>
                )}
            </div>
        </div>
    );
}

export default ForgotPassword;