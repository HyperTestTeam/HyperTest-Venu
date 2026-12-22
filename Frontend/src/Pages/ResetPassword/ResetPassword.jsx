import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Eye,
    EyeOff,
    KeyRound,
    Lock,
    ShieldCheck,
} from "lucide-react";

import API, { getApiErrorMessage } from "../../Services/api";
import BrandLogo from "../../Components/BrandLogo/BrandLogo";

import "./ResetPassword.css";

function ResetPassword() {
    const [searchParams] = useSearchParams();

    const uid = searchParams.get("uid") || "";
    const token = searchParams.get("token") || "";

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState("");

    const validLink = Boolean(uid && token);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!validLink) {
            setError("Invalid reset link. Request a new link.");
            return;
        }

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        if (password.length < 8) {
            setError("Password must contain at least 8 characters.");
            return;
        }

        setLoading(true);

        try {
            await API.post("applicants/reset-password/", {
                uid,
                token,
                new_password: password,
                confirm_password: confirmPassword,
            });

            setSuccess(true);
            setPassword("");
            setConfirmPassword("");
        } catch (err) {
            setError(
                getApiErrorMessage(
                    err,
                    "Unable to reset password. The link may have expired."
                )
            );
        } finally {
            setLoading(false);
        }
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
                        <span className="zp-showcase-badge">Account Security</span>
                    </div>

                    <div className="zp-showcase-copy">
                        <div className="zp-showcase-emblem">
                            <KeyRound size={26} />
                        </div>
                        <h2>Set a strong new password for your account.</h2>
                        <p>
                            Choose at least 8 characters with a mix of letters,
                            numbers, and symbols to keep your earnings safe.
                        </p>
                    </div>

                    <ol className="zp-showcase-steps">
                        <li className="is-done">
                            <span>1</span>
                            <div>
                                <strong>Email verified</strong>
                                <small>Reset link requested successfully</small>
                            </div>
                        </li>
                        <li className="is-done">
                            <span>2</span>
                            <div>
                                <strong>Link opened</strong>
                                <small>Your secure reset session is active</small>
                            </div>
                        </li>
                        <li className={success ? "is-done" : "is-active"}>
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

                    <div
                        className={`zp-reset-icon${
                            success ? " is-success" : !validLink ? " is-error" : ""
                        }`}
                    >
                        {success ? (
                            <CheckCircle2 size={28} />
                        ) : !validLink ? (
                            <AlertCircle size={28} />
                        ) : (
                            <Lock size={26} />
                        )}
                    </div>

                    {success ? (
                        <div className="zp-reset-panel">
                            <span className="zp-reset-eyebrow is-success">All Done</span>
                            <h1>Password Updated</h1>

                            <p className="zp-reset-description">
                                Your password has been reset successfully. You
                                can now sign in with your new password.
                            </p>

                            <Link to="/login" className="zp-reset-submit">
                                <span>Back to Login</span>
                                <ArrowRight size={18} />
                            </Link>
                        </div>
                    ) : !validLink ? (
                        <div className="zp-reset-panel">
                            <span className="zp-reset-eyebrow is-error">Link Expired</span>
                            <h1>Invalid Reset Link</h1>

                            <p className="zp-reset-description">
                                This reset link is incomplete or has expired.
                                Please request a fresh password reset link.
                            </p>

                            <Link to="/forgot-password" className="zp-reset-submit">
                                <span>Request New Link</span>
                                <ArrowRight size={18} />
                            </Link>
                        </div>
                    ) : (
                        <div className="zp-reset-panel">
                            <span className="zp-reset-eyebrow">New Credentials</span>
                            <h1>Reset Password</h1>

                            <p className="zp-reset-description">
                                Enter your new password below and confirm it to
                                update your ZayloPe account.
                            </p>

                            <form onSubmit={handleSubmit}>
                                <label htmlFor="new-password">New Password</label>

                                <div className="zp-reset-password-wrap">
                                    <Lock
                                        size={17}
                                        className="zp-reset-input-icon"
                                        aria-hidden="true"
                                    />
                                    <input
                                        id="new-password"
                                        type={showPassword ? "text" : "password"}
                                        autoComplete="new-password"
                                        placeholder="Enter new password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        disabled={loading}
                                        required
                                    />

                                    <button
                                        type="button"
                                        className="zp-reset-eye"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={
                                            showPassword ? "Hide password" : "Show password"
                                        }
                                    >
                                        {showPassword ? (
                                            <EyeOff size={18} />
                                        ) : (
                                            <Eye size={18} />
                                        )}
                                    </button>
                                </div>

                                <label htmlFor="confirm-password">Confirm Password</label>

                                <div className="zp-reset-password-wrap">
                                    <Lock
                                        size={17}
                                        className="zp-reset-input-icon"
                                        aria-hidden="true"
                                    />
                                    <input
                                        id="confirm-password"
                                        type={showConfirm ? "text" : "password"}
                                        autoComplete="new-password"
                                        placeholder="Confirm new password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        disabled={loading}
                                        required
                                    />

                                    <button
                                        type="button"
                                        className="zp-reset-eye"
                                        onClick={() => setShowConfirm(!showConfirm)}
                                        aria-label={
                                            showConfirm
                                                ? "Hide confirm password"
                                                : "Show confirm password"
                                        }
                                    >
                                        {showConfirm ? (
                                            <EyeOff size={18} />
                                        ) : (
                                            <Eye size={18} />
                                        )}
                                    </button>
                                </div>

                                {error && (
                                    <p className="zp-reset-error" role="alert">
                                        {error}
                                    </p>
                                )}

                                <button
                                    type="submit"
                                    className="zp-reset-submit"
                                    disabled={loading}
                                >
                                    <span>
                                        {loading ? "Resetting..." : "Reset Password"}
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

export default ResetPassword;
