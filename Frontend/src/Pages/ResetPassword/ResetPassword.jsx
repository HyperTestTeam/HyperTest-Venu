import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Lock, CheckCircle } from "lucide-react";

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
            <div className="zp-reset-card">
                <BrandLogo className="zp-reset-logo" />

                <div className="zp-reset-icon">
                    {success ? (
                        <CheckCircle size={26} />
                    ) : (
                        <Lock size={26} />
                    )}
                </div>

                {success ? (
                    <>
                        <h1>Password Updated</h1>

                        <p className="zp-reset-description">
                            Your password has been reset successfully.
                            You can now log in with your new password.
                        </p>

                        <Link
                            to="/login"
                            className="zp-reset-submit"
                        >
                            Back to Login
                        </Link>
                    </>
                ) : !validLink ? (
                    <>
                        <h1>Invalid Reset Link</h1>

                        <p className="zp-reset-description">
                            This link is incomplete. Please request
                            a new password reset link.
                        </p>

                        <Link
                            to="/forgot-password"
                            className="zp-reset-submit"
                        >
                            Request New Link
                        </Link>
                    </>
                ) : (
                    <>
                        <h1>Reset Password</h1>

                        <p className="zp-reset-description">
                            Enter your new password and confirm it
                            to update your account.
                        </p>

                        <form onSubmit={handleSubmit}>
                            <label htmlFor="new-password">
                                New Password
                            </label>

                            <div className="zp-reset-password-wrap">
                                <input
                                    id="new-password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    placeholder="Enter new password"
                                    value={password}
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                    disabled={loading}
                                    required
                                />

                                <button
                                    type="button"
                                    className="zp-reset-eye"
                                    onClick={() =>
                                        setShowPassword(!showPassword)
                                    }
                                    aria-label={
                                        showPassword
                                            ? "Hide password"
                                            : "Show password"
                                    }
                                >
                                    {showPassword ? (
                                        <EyeOff size={19} />
                                    ) : (
                                        <Eye size={19} />
                                    )}
                                </button>
                            </div>

                            <label htmlFor="confirm-password">
                                Confirm Password
                            </label>

                            <div className="zp-reset-password-wrap">
                                <input
                                    id="confirm-password"
                                    type={showConfirm ? "text" : "password"}
                                    autoComplete="new-password"
                                    placeholder="Confirm new password"
                                    value={confirmPassword}
                                    onChange={(e) =>
                                        setConfirmPassword(e.target.value)
                                    }
                                    disabled={loading}
                                    required
                                />

                                <button
                                    type="button"
                                    className="zp-reset-eye"
                                    onClick={() =>
                                        setShowConfirm(!showConfirm)
                                    }
                                    aria-label={
                                        showConfirm
                                            ? "Hide confirm password"
                                            : "Show confirm password"
                                    }
                                >
                                    {showConfirm ? (
                                        <EyeOff size={19} />
                                    ) : (
                                        <Eye size={19} />
                                    )}
                                </button>
                            </div>

                            {error && (
                                <p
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
                                    ? "Resetting..."
                                    : "Reset Password"}
                            </button>
                        </form>

                        <Link to="/login" className="zp-reset-back">
                            Back to Login
                        </Link>
                    </>
                )}
            </div>
        </div>
    );
}

export default ResetPassword;