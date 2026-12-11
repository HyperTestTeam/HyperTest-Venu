
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import GoogleSignInButton from "../../Components/GoogleSignIn/GoogleSignInButton";
import SlideCommit from "../../Components/SlideCommit/SlideCommit";
import rewardsBoxImg from "../../assets/zaylope-rewards-box.jpg";
import { clearAuthSession } from "../Dashboard/DashboardCompat";
import { markIntroductionLogin } from "../Dashboard/utils/onboarding";
import { markMembershipActivated } from "../Dashboard/onboarding/welcomeStorage";
import { AccountVerificationBadge } from "../MyAccount/AccountPrimitives";
import {
    accountSessionStore,
    clearAccountSessionState,
    isAuthInvalidError,
} from "../MyAccount/accountSessionStore";
import {
    clearEarningsSessionState,
    prefetchEarningsSession,
} from "../Dashboard/services/earningsSessionStore";
import "./Register.css";
import API, { getApiErrorMessage, warmUpBackend } from "../../Services/api";

function extractIndianMobileDigits(value) {
    const digits = String(value || "").replace(/\D/g, "");
    if (/^91[6-9]\d{9}$/.test(digits)) {
        return digits.slice(2);
    }
    return digits.slice(0, 10);
}

function isValidIndianMobile(value) {
    return /^[6-9]\d{9}$/.test(String(value || "").trim());
}

function hasActiveMembership(profile) {
    const membershipId = typeof profile?.membership_id === "string"
        ? profile.membership_id.trim()
        : "";
    const membershipStatus = typeof profile?.membership_status === "string"
        ? profile.membership_status.trim().toUpperCase()
        : "";
    return Boolean(membershipId) || membershipStatus === "ACTIVE";
}

function formatApiErrorMessage(err, fallbackMessage) {
    return getApiErrorMessage(err, fallbackMessage);
}

export default function Register() {
    const navigate = useNavigate();
    const location = useLocation();

    const initialRouteProfile = location.state?.profile || null;
    const initialGoogleProfile = location.state?.googleProfile || null;
    const hasRouteProfile = Boolean(initialRouteProfile && typeof initialRouteProfile === "object");
    const hasRouteGoogleSignup = Boolean(initialGoogleProfile?.email);
    const initialRouteMobile = hasRouteProfile
        ? extractIndianMobileDigits(initialRouteProfile.mobile_number)
        : "";
    const initialRouteHasMobile = Boolean(initialRouteProfile?.mobile_number && String(initialRouteProfile.mobile_number).trim());

    const [formData, setFormData] = useState(() => {
        if (hasRouteProfile) {
            return {
                full_name: String(initialRouteProfile.full_name || "").trim(),
                mobile_number: initialRouteMobile,
                email: String(initialRouteProfile.email || "").trim().toLowerCase(),
            };
        }
        if (hasRouteGoogleSignup) {
            return {
                full_name: String(initialGoogleProfile.full_name || "").trim(),
                mobile_number: "",
                email: String(initialGoogleProfile.email || "").trim().toLowerCase(),
            };
        }
        return {
            full_name: "",
            mobile_number: "",
            email: "",
        };
    });

    const [currentStep, setCurrentStep] = useState(() =>
        hasRouteProfile && initialRouteHasMobile ? 3 : 1
    );
    const [applicantId, setApplicantId] = useState(() =>
        hasRouteProfile ? initialRouteProfile.id || null : null
    );

    const [googleMode, setGoogleMode] = useState(() =>
        Boolean(hasRouteProfile || hasRouteGoogleSignup)
    );
    const [googleSessionAuthenticated, setGoogleSessionAuthenticated] = useState(() =>
        Boolean(hasRouteProfile && sessionStorage.getItem("zaylopeToken"))
    );
    const [googleEmailVerified, setGoogleEmailVerified] = useState(() =>
        Boolean(hasRouteProfile && initialRouteProfile.email_verified === true)
    );
    const [restoringSession, setRestoringSession] = useState(() =>
        Boolean(
            sessionStorage.getItem("zaylopeToken") &&
            sessionStorage.getItem("zaylopeEmail") &&
            !hasRouteProfile
        )
    );

    const [verificationType, setVerificationType] = useState("");
    const [otp, setOtp] = useState("");
    const [otpSent, setOtpSent] = useState(false);
    const [otpVerified, setOtpVerified] = useState(() =>
        Boolean(hasRouteProfile && initialRouteHasMobile)
    );

    const [paymentMethod, setPaymentMethod] = useState("");
    const [registrationAmount, setRegistrationAmount] = useState(599);
    const [paymentComplete, setPaymentComplete] = useState(false);

    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState("");
    const [error, setError] = useState("");

    const mobileInputRef = useRef(null);
    const mobileTouchedRef = useRef(false);
    const googleSubmitLockRef = useRef(false);
    const paymentLockRef = useRef(false);
    const navigatedRef = useRef(false);

    const steps = ["Personal Details", "Verification", "Payment"];

    const navigateToDashboard = useCallback((token, email) => {
        if (navigatedRef.current) return;
        navigatedRef.current = true;
        if (token && email) {
            prefetchEarningsSession({ token, email });
        }
        navigate("/dashboard", { replace: true });
    }, [navigate]);

    const applyAuthenticatedOnboardingProfile = useCallback((profile, fallbackName = "", fallbackEmail = "") => {
        const cleanEmail = String(profile?.email || fallbackEmail || "").trim().toLowerCase();
        const cleanName = String(profile?.full_name || fallbackName || "").trim();
        const rawMobile = String(profile?.mobile_number || "").trim();
        const mobileDigits = extractIndianMobileDigits(rawMobile);
        const hasMobile = Boolean(rawMobile);

        setGoogleMode(true);
        setGoogleSessionAuthenticated(true);
        setGoogleEmailVerified(profile?.email_verified === true);
        setApplicantId(profile?.id || null);
        setFormData((prev) => ({
            full_name: cleanName,
            mobile_number: mobileTouchedRef.current && !hasMobile ? prev.mobile_number : mobileDigits,
            email: cleanEmail,
        }));
        setOtpVerified(hasMobile);
        setCurrentStep(hasMobile ? 3 : 1);
        setError("");
        setSuccess("");
    }, []);

    useEffect(() => {
        warmUpBackend();
    }, []);

    useEffect(() => {
        const token = sessionStorage.getItem("zaylopeToken") || "";
        const email = sessionStorage.getItem("zaylopeEmail") || "";
        if (!token || !email.trim()) {
            return undefined;
        }

        let active = true;
        accountSessionStore
            .loadProfile({ token, email, force: true })
            .then((profile) => {
                if (!active) return;
                if (!profile) {
                    setRestoringSession(false);
                    return;
                }
                if (hasActiveMembership(profile)) {
                    navigateToDashboard(token, email);
                    return;
                }
                applyAuthenticatedOnboardingProfile(
                    profile,
                    sessionStorage.getItem("zaylopeUserName") || "",
                    email
                );
                setRestoringSession(false);
            })
            .catch((err) => {
                if (!active) return;
                if (isAuthInvalidError(err)) {
                    clearAccountSessionState();
                    clearEarningsSessionState();
                    clearAuthSession(sessionStorage);
                    setGoogleSessionAuthenticated(false);
                    setError("Your authentication session has expired. Please sign in again.");
                } else {
                    setError(
                        formatApiErrorMessage(
                            err,
                            "Unable to restore your registration progress. Please try again."
                        )
                    );
                }
                setRestoringSession(false);
            });

        return () => {
            active = false;
        };
    }, [applyAuthenticatedOnboardingProfile, navigateToDashboard]);

    useEffect(() => {
        if (googleMode && currentStep === 1 && !restoringSession) {
            mobileInputRef.current?.focus();
        }
    }, [googleMode, currentStep, restoringSession]);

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

        if (!/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(formData.email)) {
            return "Please enter a valid Gmail address.";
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
            setError(
                getApiErrorMessage(err, "Unable to send OTP. Please try again.")
            );
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSignIn = async (credentialResponse) => {
        const credential = credentialResponse?.credential;
        setSuccess("");
        setError("");

        if (!credential) {
            setError("Google sign-in did not return a credential token.");
            return;
        }

        setLoading(true);
        try {
            const response = await API.post("applicants/login/google/", {
                credential,
            });
            const data = response.data;
            if (!data?.token) {
                throw new Error("Authentication token was not received.");
            }
            const cleanEmail = (data.email || data.user?.email || "").trim().toLowerCase();
            const preferredName =
                data.user?.full_name?.trim() ||
                data.user?.name?.trim() ||
                data.user?.first_name?.trim() ||
                cleanEmail.split("@")[0];

            clearAccountSessionState();
            clearEarningsSessionState();
            sessionStorage.setItem("zaylopeToken", data.token);
            sessionStorage.setItem("zaylopeEmail", cleanEmail);
            sessionStorage.setItem("zaylopeUserName", preferredName);

            const profile = await accountSessionStore.loadProfile({
                token: data.token,
                email: cleanEmail,
                force: true,
            });

            if (hasActiveMembership(profile)) {
                markIntroductionLogin(sessionStorage);
                navigateToDashboard(data.token, cleanEmail);
                return;
            }

            if (profile) {
                applyAuthenticatedOnboardingProfile(profile, preferredName, cleanEmail);
                return;
            }

            setError("Unable to load your account profile. Please try again.");
        } catch (err) {
            const data = err.response?.data;
            if (err.response?.status === 404 && data?.needs_registration) {
                const cleanName = String(data.name || "").trim();
                const cleanEmail = String(data.email || "").trim().toLowerCase();
                setGoogleMode(true);
                setGoogleSessionAuthenticated(false);
                setGoogleEmailVerified(false);
                setApplicantId(null);
                setOtpVerified(false);
                setFormData({
                    full_name: cleanName || cleanEmail.split("@")[0],
                    mobile_number: "",
                    email: cleanEmail,
                });
                setCurrentStep(1);
                setError("");
                setSuccess("");
                return;
            }

            if (isAuthInvalidError(err)) {
                clearAccountSessionState();
                clearEarningsSessionState();
                clearAuthSession(sessionStorage);
            }

            setError(
                formatApiErrorMessage(err, "Google sign-in was unsuccessful.")
            );
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleProfileSubmit = async () => {
        if (googleSubmitLockRef.current || loading) return;

        setError("");
        setSuccess("");

        const mobileDigits = extractIndianMobileDigits(formData.mobile_number);
        if (!mobileDigits) {
            setError("Please enter your mobile number.");
            mobileInputRef.current?.focus();
            return;
        }
        if (!isValidIndianMobile(mobileDigits)) {
            setError("Please enter a valid 10-digit Indian mobile number.");
            mobileInputRef.current?.focus();
            return;
        }

        googleSubmitLockRef.current = true;
        setLoading(true);

        try {
            if (googleSessionAuthenticated && sessionStorage.getItem("zaylopeToken")) {
                const token = sessionStorage.getItem("zaylopeToken") || "";
                const email = sessionStorage.getItem("zaylopeEmail") || formData.email;
                const response = await API.patch("applicants/my-account/", {
                    mobile_number: mobileDigits,
                });
                const updatedProfile = response.data?.profile || response.data || {};
                accountSessionStore.updateProfileCache({ token, email }, updatedProfile);

                if (hasActiveMembership(updatedProfile)) {
                    navigateToDashboard(token, email);
                    return;
                }

                const resolvedId = updatedProfile.id || applicantId;
                if (!resolvedId) {
                    throw new Error("Unable to confirm applicant account details.");
                }

                setApplicantId(resolvedId);
                setGoogleEmailVerified(updatedProfile.email_verified === true);
                setFormData((prev) => ({
                    ...prev,
                    mobile_number: extractIndianMobileDigits(
                        updatedProfile.mobile_number || mobileDigits
                    ),
                }));
                setOtpVerified(true);
                setCurrentStep(3);
                return;
            }

            const applicantResponse = await API.post("applicants/", {
                full_name: formData.full_name.trim() || formData.email.split("@")[0],
                mobile_number: mobileDigits,
                email: formData.email.trim().toLowerCase(),
            });
            const applicantData = applicantResponse.data || {};

            if (!applicantData.id) {
                throw new Error("Unable to save applicant details.");
            }

            setApplicantId(applicantData.id);
            setFormData((prev) => ({
                ...prev,
                mobile_number: extractIndianMobileDigits(
                    applicantData.mobile_number || mobileDigits
                ),
            }));

            if (applicantData.token && applicantData.email_verified === true) {
                const cleanEmail = String(applicantData.email || formData.email)
                    .trim()
                    .toLowerCase();
                clearAccountSessionState();
                clearEarningsSessionState();
                sessionStorage.setItem("zaylopeToken", applicantData.token);
                sessionStorage.setItem("zaylopeEmail", cleanEmail);
                sessionStorage.setItem(
                    "zaylopeUserName",
                    String(applicantData.full_name || formData.full_name).trim()
                );
                setGoogleSessionAuthenticated(true);
                setGoogleEmailVerified(true);
                setOtpVerified(true);
                setCurrentStep(3);
                return;
            }

            setError(
                "Your mobile number was saved, but Google registration requires backend email-verification and session-token support before continuing to payment."
            );
        } catch (err) {
            if (isAuthInvalidError(err) && googleSessionAuthenticated) {
                clearAccountSessionState();
                clearEarningsSessionState();
                clearAuthSession(sessionStorage);
                setGoogleSessionAuthenticated(false);
                setError("Your authentication session has expired. Please sign in with Google again.");
                return;
            }

            setError(
                formatApiErrorMessage(err, "Unable to save mobile number. Please try again.")
            );
        } finally {
            googleSubmitLockRef.current = false;
            setLoading(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        if (googleMode && currentStep === 1) {
            handleGoogleProfileSubmit();
            return;
        }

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

        if (googleMode) {
            return;
        }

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
            setError(
                getApiErrorMessage(err, "OTP verification failed. Please try again.")
            );
        } finally {
            setLoading(false);
        }
    };

    const handleProceedPayment = async () => {
        if (paymentLockRef.current || loading || paymentComplete) return;

        setError("");
        setSuccess("");

        if (!applicantId) {
            setError("Applicant registration details are missing. Please refresh or sign in again.");
            return;
        }

        if (!paymentMethod) {
            setError("Please select a payment method.");
            return;
        }

        paymentLockRef.current = true;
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

            if (Number.isFinite(Number(orderData.amount)) && Number(orderData.amount) > 0) {
                setRegistrationAmount(Math.round(Number(orderData.amount) / 100));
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
                    setSuccess("Payment received. Verifying your payment...");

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

                        const verifyData = verifyResponse.data || {};
                        if (!verifyData.verified) {
                            setSuccess("");
                            setError(verifyData.error || "Payment verification failed.");
                            return;
                        }

                        const verifiedStatus = String(verifyData.membership_status || "")
                            .trim()
                            .toUpperCase();
                        if (verifiedStatus && verifiedStatus !== "ACTIVE") {
                            setSuccess(
                                "Payment verification is pending. Your membership will activate once confirmed."
                            );
                            return;
                        }

                        const activeToken = sessionStorage.getItem("zaylopeToken") || "";
                        const activeEmail = sessionStorage.getItem("zaylopeEmail") || formData.email;

                        if (activeToken && activeEmail) {
                            const refreshedProfile = await accountSessionStore.loadProfile({
                                token: activeToken,
                                email: activeEmail,
                                force: true,
                            });

                            if (!hasActiveMembership(refreshedProfile)) {
                                setSuccess(
                                    "Payment verification is pending activation. Please wait a moment and refresh."
                                );
                                return;
                            }

                            try { await markMembershipActivated(refreshedProfile, activeEmail, window.localStorage); } catch { /* Optional onboarding preference. */ }
                            markIntroductionLogin(sessionStorage);
                            setPaymentComplete(true);
                            setSuccess("Payment verified! Membership activated.");
                            navigateToDashboard(activeToken, activeEmail);
                            return;
                        }

                        setPaymentComplete(true);
                        try {
                            await markMembershipActivated({ id: applicantId, email: formData.email, membership_status: verifiedStatus }, formData.email, window.localStorage);
                        } catch { /* Optional welcome metadata; never changes activation. */ }
                        setSuccess("Payment successful! Registration completed.");

                        setTimeout(() => {
                            navigate("/login");
                        }, 2000);
                    } catch (err) {
                        setSuccess("");
                        setError(
                            err.response?.data?.error ||
                            "Unable to verify payment. Please contact support."
                        );
                    } finally {
                        paymentLockRef.current = false;
                        setLoading(false);
                    }
                },

                modal: {
                    ondismiss: function () {
                        setError("Payment window closed. You can try again.");
                        paymentLockRef.current = false;
                        setLoading(false);
                    },
                },
            };

            const razorpay = new window.Razorpay(options);

            razorpay.on("payment.failed", function (response) {
                setError(
                    response.error?.description || "Payment failed. Please try again."
                );
                paymentLockRef.current = false;
                setLoading(false);
            });

            razorpay.open();

        } catch (err) {
            setError(
                getApiErrorMessage(err, "Unable to start payment.")
            );
            paymentLockRef.current = false;
            setLoading(false);
        }
    };

    const selectedContact =
        verificationType === "mobile"
            ? formData.mobile_number
            : formData.email;

    const selectedVerificationName =
        verificationType === "mobile" ? "Mobile Number" : "Email Address";

    const isGoogleProfileCompletion = googleMode && currentStep === 1;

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

                    <h1>{isGoogleProfileCompletion ? "Complete your registration" : "Applicant Registration"}</h1>

                    <p className="register-description">
                        {isGoogleProfileCompletion
                            ? "Enter your mobile number to continue."
                            : googleMode && currentStep === 3
                                ? "Complete your membership payment to activate your account."
                                : "Complete all three sections to finish your ZayloPe registration."}
                    </p>

                    {!googleMode && (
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
                    )}

                    {restoringSession ? (
                        <div className="register-google-restoring" role="status" aria-live="polite">
                            <span className="z-btn-loading">
                                <span className="z-inline-spinner z-inline-spinner-dark" aria-hidden="true" />
                                Checking your registration status...
                            </span>
                        </div>
                    ) : (
                        <form className="register-form" onSubmit={handleSubmit} noValidate={isGoogleProfileCompletion}>

                            {/* GOOGLE PROFILE COMPLETION */}
                            {isGoogleProfileCompletion && (
                                <>
                                    <label htmlFor="register-google-full-name">Full Name</label>
                                    <input
                                        id="register-google-full-name"
                                        type="text"
                                        name="full_name"
                                        value={formData.full_name}
                                        readOnly
                                        aria-readonly="true"
                                    />

                                    <div className="register-google-label-row">
                                        <label htmlFor="register-google-email">Email Address</label>
                                        {googleEmailVerified && <AccountVerificationBadge verified />}
                                    </div>
                                    <input
                                        id="register-google-email"
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        readOnly
                                        aria-readonly="true"
                                    />

                                    <label htmlFor="register-google-mobile">Mobile Number</label>
                                    <div
                                        className={[
                                            "register-phone-input",
                                            error ? "is-invalid" : "",
                                            loading ? "is-disabled" : "",
                                        ]
                                            .filter(Boolean)
                                            .join(" ")}
                                    >
                                        <span className="register-phone-prefix" aria-hidden="true">+91</span>
                                        <input
                                            ref={mobileInputRef}
                                            id="register-google-mobile"
                                            type="tel"
                                            name="mobile_number"
                                            value={formData.mobile_number}
                                            onChange={(e) => {
                                                mobileTouchedRef.current = true;
                                                if (error) setError("");
                                                if (success) setSuccess("");
                                                handleChange(e);
                                            }}
                                            placeholder="Enter your mobile number"
                                            inputMode="numeric"
                                            autoComplete="tel-national"
                                            pattern="[6-9][0-9]{9}"
                                            maxLength={10}
                                            required
                                            disabled={loading}
                                            aria-invalid={Boolean(error)}
                                            aria-describedby={error ? "register-form-error" : undefined}
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        className="register-google-submit"
                                        disabled={loading}
                                    >
                                        {loading ? (
                                            <span className="z-btn-loading">
                                                <span className="z-inline-spinner" aria-hidden="true" />
                                                Saving...
                                            </span>
                                        ) : (
                                            "Continue to Payment"
                                        )}
                                    </button>
                                </>
                            )}

                            {/* PERSONAL DETAILS (NORMAL REGISTRATION) */}
                            {!googleMode && currentStep === 1 && (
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
                                            done={paymentComplete || success === "Payment successful! Registration completed."}
                                            onCommit={handleProceedPayment}
                                        />
                                    </div>
                                </>
                            )}

                            {/* SINGLE MESSAGE AREA */}
                            {error && <p id="register-form-error" className="register-error" role="alert">{error}</p>}
                            {success && <p className="register-success" role="status" aria-live="polite">{success}</p>}

                            {/* NAVIGATION */}
                            {!googleMode && (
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
                            )}

                        </form>
                    )}

                    {!googleMode && !restoringSession && (
                        <>
                            <div className="register-or-divider">
                                <span></span>
                                <p>OR</p>
                                <span></span>
                            </div>

                            <div className="register-google-wrapper">
                                <GoogleSignInButton
                                    onSuccess={handleGoogleSignIn}
                                    onError={() => {
                                        setSuccess("");
                                        setError("Google sign-in was unsuccessful.");
                                    }}
                                    text="continue_with"
                                    shape="pill"
                                    size="large"
                                    theme="outline"
                                />
                            </div>
                        </>
                    )}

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
