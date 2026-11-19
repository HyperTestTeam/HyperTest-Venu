import { useState } from "react";
import "./Register.css";
import API from "../../Services/api";

export default function Register() {
    // =========================
    // PERSONAL DETAILS
    // =========================
    const [formData, setFormData] = useState({
        full_name: "",
        mobile_number: "",
        email: "",
    });

    // =========================
    // REGISTRATION NAVIGATION
    // =========================
    const [currentStep, setCurrentStep] = useState(1);
    const [applicantId, setApplicantId] = useState(null);

    // =========================
    // OTP STATES
    // =========================
    const [mobileOTP, setMobileOTP] = useState("");
    const [emailOTP, setEmailOTP] = useState("");

    const [mobileVerified, setMobileVerified] = useState(false);
    const [emailVerified, setEmailVerified] = useState(false);

    // =========================
    // DOCUMENT STATES
    // =========================
    const [documentType, setDocumentType] = useState("");
    const [selectedFile, setSelectedFile] = useState(null);
    const [uploadedDocuments, setUploadedDocuments] = useState([]);

    // =========================
    // BANK DETAILS STATES
    // =========================
    const [bankData, setBankData] = useState({
        account_holder_name: "",
        bank_name: "",
        account_number: "",
        confirm_account_number: "",
        ifsc_code: "",
    });

    const [bankConsent, setBankConsent] = useState(false);
    const [bankDetailsSaved, setBankDetailsSaved] = useState(false);

    // =========================
    // GENERAL STATES
    // =========================
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState("");
    const [error, setError] = useState("");

    // =========================
    // REGISTRATION STEPS
    // =========================
    const steps = [
        "Personal Details",
        "Verification",
        "Documents",
        "Bank Details",
    ];

    // =========================
    // DOCUMENT TYPES
    // =========================
    const documentTypes = [
        "Aadhaar Card",
        "PAN Card",
        "Passport",
        "Voter ID",
        "Other",
    ];

    // =========================
    // FILE VALIDATION
    // =========================
    const allowedExtensions = ["pdf", "jpg", "jpeg", "png"];
    const maxFileSize = 5 * 1024 * 1024; // 5 MB

    // =========================
    // HANDLE PERSONAL INPUT
    // =========================
    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    // =========================
    // HANDLE BANK INPUT
    // =========================
    const handleBankChange = (e) => {
        const { name, value } = e.target;

        setBankData((prev) => ({
            ...prev,
            [name]:
                name === "ifsc_code"
                    ? value.toUpperCase().replace(/\s/g, "")
                    : value,
        }));
    };

    // =========================
    // PERSONAL DETAILS REGISTRATION
    // =========================
    const handleSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (currentStep === 1) {
            // Prevent duplicate applicant creation
            if (applicantId) {
                setCurrentStep(2);
                return;
            }

            setLoading(true);

            try {
                const response = await API.post(
                    "applicants/",
                    formData
                );

                setApplicantId(response.data.id);
                setSuccess("Personal details saved successfully.");
                setCurrentStep(2);
            } catch (err) {
                if (err.response?.data) {
                    const errors = err.response.data;

                    const errorMessage = Object.entries(errors)
                        .map(([field, messages]) => {
                            const readableField = field.replaceAll("_", " ");

                            const details = Array.isArray(messages)
                                ? messages.join(", ")
                                : messages;

                            return `${readableField}: ${details}`;
                        })
                        .join(" | ");

                    setError(errorMessage || "Registration failed.");
                } else {
                    setError(
                        "Unable to connect to the server. Please try again."
                    );
                }
            } finally {
                setLoading(false);
            }

            return;
        }

        // Continue navigation
        if (currentStep < 4) {
            setCurrentStep(currentStep + 1);
        }
    };

    // =========================
    // NAVIGATE BETWEEN STEPS
    // =========================
    const handleStepClick = (step) => {
        setError("");
        setSuccess("");

        if (step > 1 && !applicantId) {
            setError("Please complete Personal Details first.");
            setCurrentStep(1);
            return;
        }

        setCurrentStep(step);
    };

    // =========================
    // REQUEST MOBILE OTP
    // =========================
    const handleSendMobileOTP = async () => {
        setError("");
        setSuccess("");

        if (!applicantId) {
            setError("Please complete Personal Details first.");
            return;
        }

        if (mobileVerified) {
            setSuccess("Mobile number is already verified.");
            return;
        }

        setLoading(true);

        try {
            const response = await API.post(
                "applicants/otp/request/",
                {
                    applicant_id: applicantId,
                    verification_type: "mobile",
                }
            );

            setSuccess(
                response.data.message || "OTP request processed."
            );
        } catch (err) {
            if (err.response?.data) {
                const data = err.response.data;

                if (typeof data === "object") {
                    setError(Object.values(data).flat().join(" "));
                } else {
                    setError(String(data));
                }
            } else {
                setError("Unable to connect to the server.");
            }
        } finally {
            setLoading(false);
        }
    };

    // =========================
    // REQUEST EMAIL OTP
    // =========================
    const handleSendEmailOTP = async () => {
        setError("");
        setSuccess("");

        if (!applicantId) {
            setError("Please complete Personal Details first.");
            return;
        }

        if (emailVerified) {
            setSuccess("Email address is already verified.");
            return;
        }

        setLoading(true);

        try {
            const response = await API.post(
                "applicants/otp/request/",
                {
                    applicant_id: applicantId,
                    verification_type: "email",
                }
            );

            setSuccess(
                response.data.message || "OTP request processed."
            );
        } catch (err) {
            if (err.response?.data) {
                const data = err.response.data;

                if (typeof data === "object") {
                    setError(Object.values(data).flat().join(" "));
                } else {
                    setError(String(data));
                }
            } else {
                setError("Unable to connect to the server.");
            }
        } finally {
            setLoading(false);
        }
    };

    // =========================
    // SELECT AND VALIDATE DOCUMENT
    // =========================
    const handleFileChange = (e) => {
        setError("");
        setSuccess("");

        const file = e.target.files?.[0];

        if (!file) {
            setSelectedFile(null);
            return;
        }

        // File size validation
        if (file.size > maxFileSize) {
            setError("File size cannot exceed 5 MB.");
            setSelectedFile(null);
            e.target.value = "";
            return;
        }

        // File extension validation
        const extension = file.name.split(".").pop().toLowerCase();

        if (!allowedExtensions.includes(extension)) {
            setError(
                "Only PDF, JPG, JPEG and PNG files are allowed."
            );
            setSelectedFile(null);
            e.target.value = "";
            return;
        }

        setSelectedFile(file);
    };

    // =========================
    // UPLOAD DOCUMENT
    // =========================
    const handleUploadDocument = async () => {
        setError("");
        setSuccess("");

        if (!applicantId) {
            setError(
                "Applicant ID is missing. Complete Personal Details first."
            );
            return;
        }

        if (!documentType) {
            setError("Please select a document type.");
            return;
        }

        if (!selectedFile) {
            setError("Please select a document file.");
            return;
        }

        const uploadData = new FormData();

        uploadData.append("applicant", applicantId);
        uploadData.append("document_type", documentType);
        uploadData.append("document_file", selectedFile);

        setLoading(true);

        try {
            const response = await API.post(
                "documents/",
                uploadData
            );

            setUploadedDocuments((prev) => [
                ...prev,
                response.data,
            ]);

            setSuccess(`${documentType} uploaded successfully.`);

            setDocumentType("");
            setSelectedFile(null);

            const fileInput = document.getElementById("document-file");

            if (fileInput) {
                fileInput.value = "";
            }
        } catch (err) {
            if (err.response?.data) {
                const data = err.response.data;

                if (typeof data === "object") {
                    setError(
                        Object.entries(data)
                            .map(([field, messages]) => {
                                const readableField = field.replaceAll("_", " ");

                                const details = Array.isArray(messages)
                                    ? messages.join(", ")
                                    : messages;

                                return `${readableField}: ${details}`;
                            })
                            .join(" | ")
                    );
                } else {
                    setError(String(data));
                }
            } else {
                setError(
                    "Unable to upload document. Please try again."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    // =========================
    // FORMAT DOCUMENT DATE
    // =========================
    const formatDate = (dateString) => {
        if (!dateString) return "Just uploaded";

        return new Date(dateString).toLocaleString();
    };

    // =========================
    // SUBMIT BANK DETAILS
    // =========================
    const handleBankSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        // Applicant validation
        if (!applicantId) {
            setError(
                "Applicant ID is missing. Complete registration first."
            );
            return;
        }

        // Required fields validation
        if (
            !bankData.account_holder_name.trim() ||
            !bankData.bank_name.trim() ||
            !bankData.account_number.trim() ||
            !bankData.confirm_account_number.trim() ||
            !bankData.ifsc_code.trim()
        ) {
            setError("Please fill in all bank details.");
            return;
        }

        // Account number format validation
        if (!/^\d{9,18}$/.test(bankData.account_number)) {
            setError(
                "Please enter a valid account number containing 9–18 digits."
            );
            return;
        }

        // Account number confirmation
        if (
            bankData.account_number !==
            bankData.confirm_account_number
        ) {
            setError("Account numbers do not match.");
            return;
        }

        // IFSC validation
        if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankData.ifsc_code)) {
            setError("Please enter a valid 11-character IFSC code.");
            return;
        }

        // Consent validation
        if (!bankConsent) {
            setError(
                "Please confirm your bank details before submitting."
            );
            return;
        }

        setLoading(true);

        try {
            const payload = {
                applicant: applicantId,
                account_holder_name: bankData.account_holder_name.trim(),
                bank_name: bankData.bank_name.trim(),
                account_number: bankData.account_number,
                ifsc_code: bankData.ifsc_code.trim(),
            };

            const response = await API.post(
                "applicants/bank-details/",
                payload
            );

            setBankDetailsSaved(true);

            setSuccess(
                response.data.message ||
                "Bank details saved successfully."
            );
        } catch (err) {
            if (err.response?.status === 403) {
                setError(
                    "Access denied. The bank details API currently requires admin authentication."
                );
            } else if (err.response?.data) {
                const data = err.response.data;

                if (typeof data === "object") {
                    setError(
                        Object.entries(data)
                            .map(([field, messages]) => {
                                const readableField = field.replaceAll("_", " ");

                                const details = Array.isArray(messages)
                                    ? messages.join(", ")
                                    : messages;

                                return `${readableField}: ${details}`;
                            })
                            .join(" | ")
                    );
                } else {
                    setError(String(data));
                }
            } else {
                setError(
                    "Unable to save bank details. Please try again."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    // =========================
    // UI
    // =========================
    return (
        <div className="register-page">
            <div className="register-container">

                <h1>Applicant Registration</h1>

                <p className="register-description">
                    Complete all four sections to finish your ZayloPe registration.
                </p>

                {/* PROGRESS NAVIGATION */}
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
                                style={{ cursor: "pointer" }}
                            >
                                {stepNumber}. {step}
                            </span>
                        );
                    })}
                </div>

                <form
                    className="register-form"
                    onSubmit={handleSubmit}
                >

                    {/* ========================= */}
                    {/* STEP 1 - PERSONAL DETAILS */}
                    {/* ========================= */}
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
                            />

                            <label>Mobile Number</label>
                            <input
                                type="tel"
                                name="mobile_number"
                                value={formData.mobile_number}
                                onChange={handleChange}
                                placeholder="Enter your mobile number"
                                required
                            />

                            <label>Email Address</label>
                            <input
                                type="email"
                                name="email"
                                value={formData.email}
                                onChange={handleChange}
                                placeholder="Enter your email address"
                                required
                            />
                        </>
                    )}

                    {/* ========================= */}
                    {/* STEP 2 - VERIFICATION */}
                    {/* ========================= */}
                    {currentStep === 2 && (
                        <>
                            <h2>Verification</h2>

                            <p>
                                Verify your mobile number and email address.
                            </p>

                            {/* MOBILE VERIFICATION */}
                            <h3>Mobile Verification</h3>

                            <label>Mobile Number</label>
                            <input
                                type="tel"
                                value={formData.mobile_number}
                                readOnly
                            />

                            <button
                                type="button"
                                onClick={handleSendMobileOTP}
                                disabled={loading || mobileVerified}
                            >
                                {mobileVerified
                                    ? "Mobile Verified"
                                    : loading
                                    ? "Processing..."
                                    : "Send Mobile OTP"}
                            </button>

                            <label>Enter Mobile OTP</label>
                            <input
                                type="text"
                                value={mobileOTP}
                                onChange={(e) =>
                                    setMobileOTP(e.target.value)
                                }
                                placeholder="Enter 6-digit mobile OTP"
                                maxLength={6}
                            />

                            {/* EMAIL VERIFICATION */}
                            <h3>Email Verification</h3>

                            <label>Email Address</label>
                            <input
                                type="email"
                                value={formData.email}
                                readOnly
                            />

                            <button
                                type="button"
                                onClick={handleSendEmailOTP}
                                disabled={loading || emailVerified}
                            >
                                {emailVerified
                                    ? "Email Verified"
                                    : loading
                                    ? "Processing..."
                                    : "Send Email OTP"}
                            </button>

                            <label>Enter Email OTP</label>
                            <input
                                type="text"
                                value={emailOTP}
                                onChange={(e) =>
                                    setEmailOTP(e.target.value)
                                }
                                placeholder="Enter 6-digit email OTP"
                                maxLength={6}
                            />

                            <p>
                                OTP delivery is pending provider configuration.
                            </p>
                        </>
                    )}

                    {/* ========================= */}
                    {/* STEP 3 - DOCUMENTS */}
                    {/* ========================= */}
                    {currentStep === 3 && (
                        <>
                            <h2>Upload Documents</h2>

                            <p>
                                Upload your identity documents for registration.
                            </p>

                            <div className="document-upload-section">

                                <label htmlFor="document-type">
                                    Document Type
                                </label>

                                <select
                                    id="document-type"
                                    value={documentType}
                                    onChange={(e) =>
                                        setDocumentType(e.target.value)
                                    }
                                >
                                    <option value="">
                                        -- Select Document Type --
                                    </option>

                                    {documentTypes.map((type) => (
                                        <option
                                            key={type}
                                            value={type}
                                        >
                                            {type}
                                        </option>
                                    ))}
                                </select>

                                <label htmlFor="document-file">
                                    Select Document File
                                </label>

                                <input
                                    id="document-file"
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png"
                                    onChange={handleFileChange}
                                />

                                <small>
                                    Accepted formats: PDF, JPG, JPEG, PNG.
                                    Maximum file size: 5 MB.
                                </small>

                                {/* SELECTED FILE */}
                                {selectedFile && (
                                    <div className="selected-file">
                                        <strong>Selected File:</strong>

                                        <span>{selectedFile.name}</span>

                                        <span>
                                            {(
                                                selectedFile.size /
                                                (1024 * 1024)
                                            ).toFixed(2)} MB
                                        </span>
                                    </div>
                                )}

                                {/* UPLOAD BUTTON */}
                                <button
                                    type="button"
                                    onClick={handleUploadDocument}
                                    disabled={loading}
                                    className="document-upload-button"
                                >
                                    {loading
                                        ? "Uploading..."
                                        : "Upload Document"}
                                </button>
                            </div>

                            {/* UPLOADED DOCUMENTS */}
                            {uploadedDocuments.length > 0 && (
                                <div className="uploaded-documents">
                                    <h3>Uploaded Documents</h3>

                                    {uploadedDocuments.map((doc) => (
                                        <div
                                            className="uploaded-document-card"
                                            key={doc.id}
                                        >
                                            <div className="uploaded-document-info">
                                                <strong>
                                                    {doc.document_type}
                                                </strong>

                                                <span>
                                                    Document ID: {doc.id}
                                                </span>

                                                <span>
                                                    Uploaded:{" "}
                                                    {formatDate(
                                                        doc.uploaded_at
                                                    )}
                                                </span>
                                            </div>

                                            <span
                                                className={`document-status ${String(
                                                    doc.status || "PENDING"
                                                ).toLowerCase()}`}
                                            >
                                                {doc.status || "PENDING"}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}

                    {/* ========================= */}
                    {/* STEP 4 - BANK DETAILS */}
                    {/* ========================= */}
                    {currentStep === 4 && (
                        <>
                            <h2>Bank Account Details</h2>

                            <p>
                                Provide your bank account information carefully.
                                Make sure the details match your bank records.
                            </p>

                            <div className="bank-details-section">

                                {/* ACCOUNT HOLDER NAME */}
                                <label htmlFor="account-holder-name">
                                    Account Holder Name
                                </label>

                                <input
                                    id="account-holder-name"
                                    type="text"
                                    name="account_holder_name"
                                    value={bankData.account_holder_name}
                                    onChange={handleBankChange}
                                    placeholder="Enter account holder name"
                                    autoComplete="name"
                                    required
                                />

                                {/* BANK NAME */}
                                <label htmlFor="bank-name">
                                    Bank Name
                                </label>

                                <input
                                    id="bank-name"
                                    type="text"
                                    name="bank_name"
                                    value={bankData.bank_name}
                                    onChange={handleBankChange}
                                    placeholder="Enter bank name"
                                    required
                                />

                                {/* ACCOUNT NUMBER */}
                                <label htmlFor="account-number">
                                    Account Number
                                </label>

                                <input
                                    id="account-number"
                                    type="password"
                                    name="account_number"
                                    value={bankData.account_number}
                                    onChange={handleBankChange}
                                    placeholder="Enter account number"
                                    autoComplete="new-password"
                                    inputMode="numeric"
                                    maxLength={18}
                                    required
                                />

                                {/* CONFIRM ACCOUNT NUMBER */}
                                <label htmlFor="confirm-account-number">
                                    Confirm Account Number
                                </label>

                                <input
                                    id="confirm-account-number"
                                    type="password"
                                    name="confirm_account_number"
                                    value={bankData.confirm_account_number}
                                    onChange={handleBankChange}
                                    placeholder="Re-enter account number"
                                    autoComplete="new-password"
                                    inputMode="numeric"
                                    maxLength={18}
                                    required
                                />

                                {/* IFSC */}
                                <label htmlFor="ifsc-code">
                                    IFSC Code
                                </label>

                                <input
                                    id="ifsc-code"
                                    type="text"
                                    name="ifsc_code"
                                    value={bankData.ifsc_code}
                                    onChange={handleBankChange}
                                    placeholder="e.g. SBIN0001234"
                                    maxLength={11}
                                    autoCapitalize="characters"
                                    required
                                />

                                <small className="bank-info-note">
                                    IFSC code must contain 11 characters.
                                </small>

                                {/* CONSENT */}
                                <div className="bank-consent">
                                    <input
                                        type="checkbox"
                                        id="bank-consent"
                                        checked={bankConsent}
                                        onChange={(e) =>
                                            setBankConsent(e.target.checked)
                                        }
                                    />

                                    <label htmlFor="bank-consent">
                                        I confirm that the bank details provided
                                        above are accurate and that I am
                                        authorized to use this account.
                                    </label>
                                </div>

                                {/* SAVE BANK DETAILS */}
                                <button
                                    type="button"
                                    className="bank-submit-button"
                                    onClick={handleBankSubmit}
                                    disabled={
                                        loading || bankDetailsSaved
                                    }
                                >
                                    {bankDetailsSaved
                                        ? "Bank Details Saved"
                                        : loading
                                        ? "Saving Bank Details..."
                                        : "Save Bank Details"}
                                </button>
                            </div>
                        </>
                    )}

                    {/* ========================= */}
                    {/* ERROR MESSAGE */}
                    {/* ========================= */}
                    {error && (
                        <p className="register-error">
                            {error}
                        </p>
                    )}

                    {/* ========================= */}
                    {/* SUCCESS MESSAGE */}
                    {/* ========================= */}
                    {success && (
                        <p className="register-success">
                            {success}
                        </p>
                    )}

                    {/* ========================= */}
                    {/* NAVIGATION BUTTONS */}
                    {/* ========================= */}
                    <div className="register-buttons">

                        {currentStep > 1 && (
                            <button
                                type="button"
                                onClick={() =>
                                    handleStepClick(currentStep - 1)
                                }
                                disabled={loading}
                            >
                                Back
                            </button>
                        )}

                        {currentStep < 4 && (
                            <button
                                type="submit"
                                disabled={loading}
                            >
                                {loading
                                    ? "Submitting..."
                                    : "Continue"}
                            </button>
                        )}
                    </div>

                    {/* ========================= */}
                    {/* APPLICANT ID */}
                    {/* ========================= */}
                    {applicantId && (
                        <p className="register-success">
                            Applicant ID: {applicantId}
                        </p>
                    )}

                </form>
            </div>
        </div>
    );
}