
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import SlideCommit from "../../Components/SlideCommit/SlideCommit";
import rewardsBoxImg from "../../assets/zaylope-rewards-box.jpg";
import "./Register.css";
import API from "../../Services/api";

const sanitizeGoogleName = (name) =>
    (name || "")
        .replace(/[^a-zA-Z\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

const getInitialGoogleState = (state) => {
    if (!state || (!state.googlePrefill && state.resumeStep !== 3)) {
        return {
            hasPrefill: false,
            fullName: "",
            email: "",
            googleVerifiedEmail: "",
            currentStep: 1,
            applicantId: null,
            verificationType: "",
            otpSent: false,
            otpVerified: false,
            success: "",
        };
    }

    const prefillEmail = (state.googlePrefill?.email || "")
        .trim()
        .toLowerCase();
    const prefillName = sanitizeGoogleName(state.googlePrefill?.full_name);

    if (state.resumeStep === 3 && state.applicantId) {
        return {
            hasPrefill: true,
            fullName: prefillName,
            email: prefillEmail,
            googleVerifiedEmail: prefillEmail,
            currentStep: 3,
            applicantId: state.applicantId,
            verificationType: state.verificationType || "email",
            otpSent: true,
            otpVerified: true,
            success:
                state.notice ||
                "Please complete your membership payment to finish registration.",
        };
    }

    return {
        hasPrefill: true,
        fullName: prefillName,
        email: prefillEmail,
        googleVerifiedEmail: prefillEmail,
        currentStep: 1,
        applicantId: null,
        verificationType: "",
        otpSent: false,
        otpVerified: false,
        success:
            state.notice ||
            "Google account verified. Please enter your 10-digit mobile number and choose an OTP verification method.",
    };
};

export default function Register() {
    const navigate = useNavigate();
    const location = useLocation();
    const [initialGoogleState] = useState(() =>
        getInitialGoogleState(location.state)
    );

    const [formData, setFormData] = useState(() => ({
        full_name: initialGoogleState.fullName,
        mobile_number: "",
        email: initialGoogleState.email,
    }));
    const [googleVerifiedEmail, setGoogleVerifiedEmail] = useState(
        initialGoogleState.googleVerifiedEmail
    );

    const [currentStep, setCurrentStep] = useState(
        initialGoogleState.currentStep
    );
    const [applicantId, setApplicantId] = useState(
        initialGoogleState.applicantId
    );

    const [verificationType, setVerificationType] = useState(
        initialGoogleState.verificationType
    );
    const [otp, setOtp] = useState("");
    const [otpSent, setOtpSent] = useState(initialGoogleState.otpSent);
    const [otpVerified, setOtpVerified] = useState(
        initialGoogleState.otpVerified
    );

    const [paymentMethod, setPaymentMethod] = useState("");

    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(initialGoogleState.success);
    const [error, setError] = useState("");

    const registrationAmount = 599;

    const steps = ["Personal Details", "Verification", "Payment"];

    useEffect(() => {
        if (
            location.state &&
            (location.state.googlePrefill || location.state.resumeStep === 3)
        ) {
            navigate(location.pathname, { replace: true, state: null });
        }
    }, [location.pathname, location.state, navigate]);

    const loadRazorpayScript = () => {
        return new Promise((resolve) => {
            if (window.Razorpay) {
                resolve(true);
                return;
            }

            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.body.appendChild(script);
        });
    };

    const validatePersonalDetails = () => {
        if (!/^[a-zA-Z\s]+$/.test(formData.full_name.trim())) {
            return "Please enter a valid full name.";
        }

        if (!/^\d{10}$/.test(formData.mobile_number)) {
            return "Please enter a valid 10-digit mobile number.";
        }

        const isGoogleEmail =
            Boolean(googleVerifiedEmail) &&
            formData.email === googleVerifiedEmail;

        const isValidEmail = isGoogleEmail
            ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)
            : /^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(formData.email);

        if (!isValidEmail) {
            return isGoogleEmail
                ? "Please enter a valid email address."
                : "Please enter a valid Gmail address.";
        }

        return "";
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        let updatedValue = value;

        if (name === "full_name") {
            updatedValue = value.replace(/[^a-zA-Z\s]/g, "");
        }

        if (name === "mobile_number") {
            updatedValue = value.replace(/\D/g, "").slice(0, 10);
        }

        if (name === "email") {
            updatedValue = value.toLowerCase().replace(/\s/g, "");
        }

        setFormData((prev) => ({
            ...prev,
            [name]: updatedValue,
        }));
    };

    // Select method and send OTP immediately
    const handleVerificationSelection = async (type) => {
        setError("");
        setSuccess("");

        if (applicantId && verificationType !== type) {
            setError("Verification method cannot be changed after registration details are saved.");
            return;
        }

        if (applicantId && otpSent && verificationType === type) {
            setCurrentStep(2);
            setSuccess("OTP has already been sent. Please enter it.");
            return;
        }

        const validationError = validatePersonalDetails();

        if (validationError) {
            setError(validationError);
            return;
        }

        setVerificationType(type);
        setOtp("");
        setOtpVerified(false);
        setLoading(true);

        let savedApplicantId = applicantId;

        try {
            if (!savedApplicantId) {
                const applicantResponse = await API.post(
                    "applicants/",
                    formData
                );

                savedApplicantId = applicantResponse.data.id;

                if (!savedApplicantId) {
                    throw new Error("Applicant registration failed.");
                }

                setApplicantId(savedApplicantId);
            }

            const otpResponse = await API.post(
                "applicants/otp/request/",
                {
                    applicant_id: savedApplicantId,
                    verification_type: type,
                }
            );

            setOtpSent(true);
            setOtp("");
            setCurrentStep(2);

            setSuccess(
                otpResponse.data.message ||
                `OTP sent successfully to your ${type === "mobile" ? "mobile number" : "email address"}.`
            );

        } catch (err) {
            const data = err.response?.data;

            if (data && typeof data === "object") {
                setError(
                    Object.entries(data)
                        .map(([field, messages]) => {
                            const details = Array.isArray(messages)
                                ? messages.join(", ")
                                : String(messages);

                            return `${field.replaceAll("_", " ")}: ${details}`;
                        })
                        .join(" | ")
                );
            } else {
                setError(err.message || "Unable to send OTP. Please try again.");
            }
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (currentStep === 1) {
            const validationError = validatePersonalDetails();

            if (validationError) {
                setError(validationError);
                return;
            }

            if (!verificationType || !otpSent) {
                setError("Please select a verification method to receive your OTP.");
            }
        }

        if (currentStep === 2) {
            if (!otpVerified) {
                setError("Please verify your OTP before continuing.");
                return;
            }

            setCurrentStep(3);
        }
    };

    const handleStepClick = (step) => {
        setError("");
        setSuccess("");

        if (step > 1 && (!applicantId || !otpSent)) {
            setError("Please complete your personal details and send the OTP first.");
            setCurrentStep(1);
            return;
        }

        if (step > 2 && !otpVerified) {
            setError("Please verify your OTP first.");
            setCurrentStep(2);
            return;
        }

        setCurrentStep(step);
    };

    const handleVerifyOTP = async () => {
        setError("");
        setSuccess("");

        if (!/^\d{6}$/.test(otp)) {
            setError("Please enter a valid 6-digit OTP.");
            return;
        }

        setLoading(true);

        try {
            const response = await API.post(
                "applicants/otp/verify/",
                {
                    applicant_id: applicantId,
                    verification_type: verificationType,
                    otp,
                }
            );

            if (response.data.verified) {
                setOtpVerified(true);
                setSuccess("OTP verified successfully.");
            } else {
                setError("OTP verification failed. Please try again.");
            }

        } catch (err) {
            const data = err.response?.data;

            setError(
                data && typeof data === "object"
                    ? Object.values(data).flat().join(" ")
                    : "Unable to connect to the server."
            );
        } finally {
            setLoading(false);
        }
    };

    const handleProceedPayment = async () => {
        setError("");
        setSuccess("");

        if (!paymentMethod) {
            setError("Please select a payment method.");
            return;
        }

        setLoading(true);

        try {
            const scriptLoaded = await loadRazorpayScript();

            if (!scriptLoaded) {
                throw new Error("Unable to load Razorpay. Check your internet connection.");
            }

            const orderResponse = await API.post(
                "payments/create/",
                {
                    applicant_id: applicantId,
                    payment_method: paymentMethod,
                }
            );

            const orderData = orderResponse.data;

            if (
                !orderData.razorpay_order_id ||
                !orderData.razorpay_key_id ||
                !orderData.payment_id
            ) {
                throw new Error("Invalid Razorpay order response.");
            }

            const options = {
                key: orderData.razorpay_key_id,
                amount: orderData.amount,
                currency: orderData.currency,
                name: "ZayloPe",
                description: "Registration Membership Fee",
                order_id: orderData.razorpay_order_id,

                prefill: {
                    name: orderData.applicant_name || formData.full_name,
                    email: orderData.applicant_email || formData.email,
                    contact: orderData.applicant_mobile || formData.mobile_number,
                },

                theme: {
                    color: "#16a34a",
                },

                handler: async function (response) {
                    setLoading(true);
                    setError("");
                    setSuccess("Verifying your payment...");

                    try {
                        const verifyResponse = await API.post(
                            "payments/verify/",
                            {
                                payment_id: orderData.payment_id,
                                razorpay_order_id: response.razorpay_order_id,
                                razorpay_payment_id: response.razorpay_payment_id,
                                razorpay_signature: response.razorpay_signature,
                            }
                        );

                        if (verifyResponse.data.verified) {
                            setSuccess("Payment successful! Registration completed.");

                            setTimeout(() => {
                                navigate("/login");
                            }, 2000);
                        } else {
                            setError("Payment verification failed.");
                        }

                    } catch (err) {
                        setError(
                            err.response?.data?.error ||
                            "Unable to verify payment. Please contact support."
                        );
                    } finally {
                        setLoading(false);
                    }
                },

                modal: {
                    ondismiss: function () {
                        setError("Payment window closed. You can try again.");
                        setLoading(false);
                    },
                },
            };

            const razorpay = new window.Razorpay(options);

            razorpay.on("payment.failed", function (response) {
                setError(
                    response.error?.description || "Payment failed. Please try again."
                );
                setLoading(false);
            });

            razorpay.open();

        } catch (err) {
            setError(
                err.response?.data?.error ||
                err.message ||
                "Unable to start payment."
            );
            setLoading(false);
        }
    };

    const handleGoogleRegister = async (credentialResponse) => {
        setError("");
        setSuccess("");

        if (applicantId) {
            setError(
                "Registration is already in progress for this session. Please continue verification or refresh to start over."
            );
            return;
        }

        const credential = credentialResponse?.credential;
        if (!credential) {
            setError("Google sign-in did not return a credential. Please try again.");
            return;
        }

        setLoading(true);

        try {
            const response = await API.post("applicants/google/register/", {
                credential,
            });

            const googleUser = response.data?.google_user;
            if (!googleUser?.email) {
                throw new Error("Unable to retrieve Google account details.");
            }

            const normalizedEmail = googleUser.email.trim().toLowerCase();
            const cleanName = sanitizeGoogleName(googleUser.full_name);

            setFormData((prev) => ({
                ...prev,
                full_name: cleanName || prev.full_name,
                email: normalizedEmail,
            }));
            setGoogleVerifiedEmail(normalizedEmail);
            setCurrentStep(1);
            setSuccess(
                response.data?.message ||
                "Google account verified. Please enter your mobile number and choose an OTP verification method."
            );
        } catch (err) {
            const data = err.response?.data;
            setError(
                data?.error ||
                data?.message ||
                err.message ||
                "Google registration failed. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    const selectedContact =
        verificationType === "mobile"
            ? formData.mobile_number
            : formData.email;

    const selectedVerificationName =
        verificationType === "mobile" ? "Mobile Number" : "Email Address";

    return (
        <div className="register-page">
            <div className="register-shell">
                {/* LEFT MEMBERSHIP SHOWCASE PANEL */}
                <aside className="register-showcase">
                    <div>
                        <span className="register-badge-pill">ZayloPe Membership</span>
                        <h2 className="register-showcase-title">
                            Start earning with <span>ZayloPe</span> today.
                        </h2>
                        <p className="register-showcase-copy">
                            Unlock your partner account in 3 quick steps and start
                            monetizing every recommendation.
                        </p>

                        <div className="register-fee-box">
                            <span>One-Time Membership</span>
                            <strong>₹{registrationAmount}/-</strong>
                        </div>
                    </div>

                    {/* ZAYLOPE REWARDS BOX IMAGE */}
                    <div className="zaylope-festival-box">
                        <img
                            src={rewardsBoxImg}
                            alt="ZayloPe Partner Rewards Box"
                            className="festival-box-image"
                        />
                    </div>

                    <ul className="register-perks-list">
                        <li>
                            <span className="perk-check" aria-hidden="true">✓</span>
                            <span>Instant Mobile or Email OTP verification</span>
                        </li>
                        <li>
                            <span className="perk-check" aria-hidden="true">✓</span>
                            <span>Access 100+ top brand affiliate deals</span>
                        </li>
                        <li>
                            <span className="perk-check" aria-hidden="true">✓</span>
                            <span>Secure Razorpay UPI &amp; Card checkout</span>
                        </li>
                    </ul>
                </aside>

                {/* RIGHT FORM PANEL */}
                <div className="register-container">

                    <h1>Applicant Registration</h1>

                    <p className="register-description">
                        Complete all three sections to finish your ZayloPe registration.
                    </p>

                <div className="register-progress">
                    {steps.map((step, index) => {
                        const stepNumber = index + 1;

                        return (
                            <span
                                key={stepNumber}
                                className={
                                    currentStep === stepNumber
                                        ? "active-step"
                                        : currentStep > stepNumber
                                        ? "completed-step"
                                        : ""
                                }
                                onClick={() => handleStepClick(stepNumber)}
                            >
                                {stepNumber}. {step}
                            </span>
                        );
                    })}
                </div>

                <form className="register-form" onSubmit={handleSubmit}>

                    {/* PERSONAL DETAILS */}
                    {currentStep === 1 && (
                        <>
                            <h2>Personal Information</h2>

                            <label>Full Name</label>
                            <input
                                type="text"
                                name="full_name"
                                value={formData.full_name}
                                onChange={handleChange}
                                placeholder="Enter your full name"
                                required
                                disabled={!!applicantId}
                            />

                            <label>Mobile Number</label>
                            <input
                                type="tel"
                                name="mobile_number"
                                value={formData.mobile_number}
                                onChange={handleChange}
                                placeholder="Enter your 10-digit mobile number"
                                maxLength={10}
                                required
                                disabled={!!applicantId}
                            />

                            <label>Email Address</label>
                            <input
                                type="email"
                                name="email"
                                value={formData.email}
                                onChange={handleChange}
                                placeholder="Enter your Gmail address"
                                required
                                disabled={!!applicantId}
                            />

                            <div className="verification-selection">
                                <h3>Choose OTP Verification Method</h3>

                                <p>
                                    Select your preferred method. OTP will be sent immediately.
                                </p>

                                <div className="otp-method-buttons">
                                    <button
                                        type="button"
                                        className={verificationType === "mobile" ? "selected-verification" : ""}
                                        onClick={() => handleVerificationSelection("mobile")}
                                        disabled={loading || (!!applicantId && verificationType !== "mobile")}
                                    >
                                        {loading && verificationType === "mobile" ? (
                                            <span className="z-btn-loading">
                                                <span className="z-inline-spinner z-inline-spinner-dark" aria-hidden="true" />
                                                Sending...
                                            </span>
                                        ) : (
                                            "Mobile OTP"
                                        )}
                                    </button>

                                    <button
                                        type="button"
                                        className={verificationType === "email" ? "selected-verification" : ""}
                                        onClick={() => handleVerificationSelection("email")}
                                        disabled={loading || (!!applicantId && verificationType !== "email")}
                                    >
                                        {loading && verificationType === "email" ? (
                                            <span className="z-btn-loading">
                                                <span className="z-inline-spinner z-inline-spinner-dark" aria-hidden="true" />
                                                Sending...
                                            </span>
                                        ) : (
                                            "Email OTP"
                                        )}
                                    </button>
                                </div>
                            </div>
                        </>
                    )}

                    {/* OTP VERIFICATION */}
                    {currentStep === 2 && (
                        <>
                            <h2>{selectedVerificationName} Verification</h2>

                            <label>{selectedVerificationName}</label>

                            <input
                                type={verificationType === "mobile" ? "tel" : "email"}
                                value={selectedContact}
                                readOnly
                            />

                            {!otpVerified ? (
                                <>
                                    <label>Enter 6-Digit OTP</label>

                                    <input
                                        type="text"
                                        value={otp}
                                        onChange={(e) =>
                                            setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                                        }
                                        placeholder="Enter your 6-digit OTP"
                                        maxLength={6}
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                    />

                                    <button
                                        type="button"
                                        onClick={handleVerifyOTP}
                                        disabled={loading || otp.length !== 6}
                                    >
                                        {loading ? (
                                            <span className="z-btn-loading">
                                                <span className="z-inline-spinner" aria-hidden="true" />
                                                Verifying...
                                            </span>
                                        ) : (
                                            "Verify OTP"
                                        )}
                                    </button>
                                </>
                            ) : (
                                <p className="register-success">
                                    {selectedVerificationName} verified successfully.
                                </p>
                            )}
                        </>
                    )}

                    {/* PAYMENT */}
                    {currentStep === 3 && (
                        <>
                            <h2>Payment Details</h2>

                            <p>Complete your registration by paying the membership fee.</p>

                            <div className="payment-section">
                                <div className="payment-amount">
                                    <label>Membership Amount</label>
                                    <h2>₹{registrationAmount}/-</h2>
                                </div>

                                <h3>Select Payment Method</h3>

                                <div className="payment-methods">
                                    {["UPI", "CREDIT_CARD", "DEBIT_CARD"].map((method) => (
                                        <label
                                            key={method}
                                            className={
                                                paymentMethod === method
                                                    ? "payment-method selected-payment"
                                                    : "payment-method"
                                            }
                                        >
                                            <input
                                                type="radio"
                                                name="payment_method"
                                                value={method}
                                                checked={paymentMethod === method}
                                                onChange={(e) => setPaymentMethod(e.target.value)}
                                            />

                                            <span>
                                                {method === "CREDIT_CARD"
                                                    ? "Credit Card"
                                                    : method === "DEBIT_CARD"
                                                    ? "Debit Card"
                                                    : "UPI"}
                                            </span>
                                        </label>
                                    ))}
                                </div>

                                <SlideCommit
                                    label={`Slide to Pay ₹${registrationAmount}`}
                                    loadingLabel="Processing Payment..."
                                    doneLabel="Paid! Redirecting..."
                                    loading={loading}
                                    done={success === "Payment successful! Registration completed."}
                                    onCommit={handleProceedPayment}
                                />
                            </div>
                        </>
                    )}

                    {/* SINGLE MESSAGE AREA */}
                    {error && <p className="register-error">{error}</p>}
                    {success && <p className="register-success">{success}</p>}

                    {/* NAVIGATION */}
                    <div className="register-buttons">
                        {currentStep > 1 && (
                            <button
                                type="button"
                                onClick={() => handleStepClick(currentStep - 1)}
                                disabled={loading}
                            >
                                Back
                            </button>
                        )}

                        {currentStep === 2 && (
                            <button
                                type="submit"
                                disabled={loading || !otpVerified}
                            >
                                Continue
                            </button>
                        )}
                    </div>

                </form>

                    <div className="register-or-divider">
                        <span></span>
                        <p>OR</p>
                        <span></span>
                    </div>

                    <div className="register-google-wrapper">
                        <GoogleLogin
                            onSuccess={handleGoogleRegister}
                            onError={() => {
                                setSuccess("");
                                setError("Google sign-in was cancelled or unsuccessful.");
                            }}
                            useOneTap={false}
                            auto_select={false}
                            text="continue_with"
                            shape="pill"
                            size="large"
                            theme="outline"
                            width="100%"
                        />
                    </div>

                    <p className="register-login-switch">
                        <span>Already have an account?</span>{" "}
                        <Link to="/login" className="register-login-link">
                            Login Now <span className="switch-arrow" aria-hidden="true">→</span>
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
