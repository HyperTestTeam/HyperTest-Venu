import { useState, useEffect, useRef } from "react";
import { Camera, X } from "lucide-react";
import API from "../../Services/api";
import UserAvatar from "../../Components/UserAvatar/UserAvatar";
import {
    getSavedAvatar,
    resizeImageFile,
    setSavedAvatar,
    setSavedGender
} from "../../Components/UserAvatar/avatarStorage";
import "./MyAccount.css";

export default function MyAccount({ demoMode = false }) {
    const [activeTab, setActiveTab] = useState("Profile");

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const avatarInputRef = useRef(null);
    const [hasCustomAvatar, setHasCustomAvatar] = useState(() => Boolean(getSavedAvatar()));

    const cachedAccount = (() => {
        try {
            const raw = sessionStorage.getItem("zaylopeAccountCache");
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            const currentEmail = sessionStorage.getItem("zaylopeEmail") || "";
            return !currentEmail || parsed.email === currentEmail ? parsed : null;
        } catch {
            return null;
        }
    })();

    const handleAvatarUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const dataUrl = await resizeImageFile(file);
            setSavedAvatar(dataUrl);
            setHasCustomAvatar(true);
            setMessage("Profile picture updated.");
            setError("");
        } catch (err) {
            setError(err.message || "Could not update profile picture.");
        } finally {
            e.target.value = "";
        }
    };

    const handleAvatarRemove = () => {
        setSavedAvatar("");
        setHasCustomAvatar(false);
        setMessage("Reverted to default profile picture.");
        setError("");
    };

    // PROFILE STATE
    const [profile, setProfile] = useState(() => cachedAccount?.profile || {
        membershipId: "",
        name: sessionStorage.getItem("zaylopeUserName") || "",
        email: sessionStorage.getItem("zaylopeEmail") || "",
        phone: "",
        dob: "",
        gender: "Male",
        whatsapp: "",
        panName: "",
        pan: "",
        gst: "No"
    });

    // ADDRESS STATE
    const [address, setAddress] = useState(() => cachedAccount?.address || {
        house: "",
        area: "",
        landmark: "",
        pinCode: "",
        locality: "",
        city: "",
        state: ""
    });

    // PASSWORD STATE
    const [passwordData, setPasswordData] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
    });

    // NOTIFICATION STATE
    const [notifications, setNotifications] = useState(() => cachedAccount?.notifications || {
        email: true,
        sms: false,
        whatsapp: false
    });

    // ACCOUNT TABS
    const tabs = [
        "Profile",
        "Address",
        "Manage Password",
        "My Notifications",
        "My Earnings",
        "My Activity"
    ];

    // INDIAN STATES AND UNION TERRITORIES
    const states = [
        "Andhra Pradesh",
        "Arunachal Pradesh",
        "Assam",
        "Bihar",
        "Chhattisgarh",
        "Goa",
        "Gujarat",
        "Haryana",
        "Himachal Pradesh",
        "Jharkhand",
        "Karnataka",
        "Kerala",
        "Madhya Pradesh",
        "Maharashtra",
        "Manipur",
        "Meghalaya",
        "Mizoram",
        "Nagaland",
        "Odisha",
        "Punjab",
        "Rajasthan",
        "Sikkim",
        "Tamil Nadu",
        "Telangana",
        "Tripura",
        "Uttar Pradesh",
        "Uttarakhand",
        "West Bengal",
        "Andaman and Nicobar Islands",
        "Chandigarh",
        "Dadra and Nagar Haveli and Daman and Diu",
        "Delhi",
        "Jammu and Kashmir",
        "Ladakh",
        "Lakshadweep",
        "Puducherry"
    ];

    // API ERROR HANDLER
    const getErrorMessage = (err) => {
        if (err.response?.status === 401) {
            return "Your session has expired. Please log in again.";
        }

        const data = err.response?.data;

        if (typeof data?.error === "string") {
            return data.error;
        }

        if (typeof data?.detail === "string") {
            return data.detail;
        }

        if (Array.isArray(data?.error)) {
            return data.error.join(", ");
        }

        if (data && typeof data === "object") {
            const firstError = Object.values(data).flat()[0];

            if (typeof firstError === "string") {
                return firstError;
            }
        }

        return "Something went wrong. Please try again..";
    };

    // LOAD ACCOUNT INFORMATION
    useEffect(() => {
        let isMounted = true;

        if (demoMode || !sessionStorage.getItem("zaylopeToken")) {
            setLoading(false);
            return () => {
                isMounted = false;
            };
        }

        const loadAccountData = async (attempt = 0) => {
            setError("");

            try {
                const saveToCache = (updates) => {
                    try {
                        const existing = JSON.parse(sessionStorage.getItem("zaylopeAccountCache") || "{}");
                        sessionStorage.setItem("zaylopeAccountCache", JSON.stringify({
                            email: updates.profile?.email || existing.email || sessionStorage.getItem("zaylopeEmail") || "",
                            profile: updates.profile || existing.profile || profile,
                            address: updates.address || existing.address || address,
                            notifications: updates.notifications || existing.notifications || notifications
                        }));
                    } catch {
                        // ignore storage quota errors
                    }
                };

                const profileReq = API.get("applicants/my-account/").then((res) => {
                    if (!isMounted) return;
                    const data = res.data;
                    const nextProfile = {
                        membershipId: data.membership_id || "",
                        name: data.full_name || "",
                        email: data.email || "",
                        phone: data.mobile_number || "",
                        dob: data.date_of_birth || "",
                        gender: data.gender || "Male",
                        whatsapp: data.whatsapp_link || "",
                        panName: data.pan_name || "",
                        pan: data.pan_number || "",
                        gst: data.gst_applicable ? "Yes" : "No"
                    };
                    setProfile(nextProfile);
                    setSavedGender(nextProfile.gender);
                    saveToCache({ profile: nextProfile });
                });

                const addressReq = API.get("applicants/address/").then((res) => {
                    if (!isMounted) return;
                    const data = res.data;
                    const nextAddress = {
                        house: data.house || "",
                        area: data.area || "",
                        landmark: data.landmark || "",
                        pinCode: data.pin_code || "",
                        locality: data.locality || "",
                        city: data.city || "",
                        state: data.state || ""
                    };
                    setAddress(nextAddress);
                    saveToCache({ address: nextAddress });
                });

                const notifReq = API.get("applicants/notifications/").then((res) => {
                    if (!isMounted) return;
                    const data = res.data;
                    const nextNotifications = {
                        email: data.email_notifications ?? true,
                        sms: data.sms_notifications ?? false,
                        whatsapp: data.whatsapp_notifications ?? false
                    };
                    setNotifications(nextNotifications);
                    saveToCache({ notifications: nextNotifications });
                });

                const results = await Promise.allSettled([profileReq, addressReq, notifReq]);

                if (!isMounted) return;

                if (
                    results[0].status === "rejected" &&
                    results[0].reason?.code === "ECONNABORTED" &&
                    attempt < 1
                ) {
                    return loadAccountData(attempt + 1);
                }

                if (results[0].status === "rejected" && !cachedAccount) {
                    setError(getErrorMessage(results[0].reason));
                }

            } catch (err) {
                if (isMounted) {
                    setError(getErrorMessage(err));
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        loadAccountData();

        return () => {
            isMounted = false;
        };
    }, [demoMode]);

    // COPY MEMBERSHIP ID
    const handleCopyMembershipId = async () => {
        if (!profile.membershipId) return;

        try {
            await navigator.clipboard.writeText(
                profile.membershipId
            );

            setMessage("Membership ID copied successfully!");
            setError("");

        } catch (err) {
            setError(
                "Unable to copy Membership ID. Please copy it manually."
            );
        }
    };

    // PROFILE INPUT HANDLER
    const handleChange = (e) => {
        const { name, value } = e.target;
        if (name === "gender") setSavedGender(value);

        if (name === "gender") {
            setSavedGender(value);
        }

        setProfile((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    // PAN INPUT HANDLER
    const handlePanChange = (e) => {
        const value = e.target.value
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 10);

        setProfile((prev) => ({
            ...prev,
            pan: value
        }));
    };

    // ADDRESS INPUT HANDLER
    const handleAddressChange = (e) => {
        const { name, value } = e.target;

        setAddress((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    // PASSWORD INPUT HANDLER
    const handlePasswordChange = (e) => {
        const { name, value } = e.target;

        setPasswordData((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    // NOTIFICATION TOGGLE HANDLER
    const handleNotificationChange = (e) => {
        const { name, checked } = e.target;

        setNotifications((prev) => ({
            ...prev,
            [name]: checked
        }));
    };

    // SAVE PROFILE
    const handleSave = async (e) => {
        e.preventDefault();

        setSaving(true);
        setMessage("");
        setError("");

        const panPattern = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

        if (profile.pan && !panPattern.test(profile.pan)) {
            setError(
                "Enter a valid 10-character PAN number (ABCDE1234F)."
            );
            setSaving(false);
            return;
        }

        try {
            const payload = {
                full_name: profile.name.trim(),
                mobile_number: profile.phone.trim(),
                date_of_birth: profile.dob || null,
                gender: profile.gender,
                whatsapp_link: profile.whatsapp.trim(),
                pan_name: profile.panName.trim(),
                pan_number: profile.pan.trim().toUpperCase(),
                gst_applicable: profile.gst === "Yes"
            };

            const response = await API.patch(
                "applicants/my-account/",
                payload
            );

            setMessage(
                response.data.message ||
                "Profile updated successfully."
            );

            if (response.data.profile) {
                const data = response.data.profile;

                setProfile((prev) => ({
                    ...prev,
                    membershipId:
                        data.membership_id ?? prev.membershipId,
                    name: data.full_name || "",
                    phone: data.mobile_number || "",
                    dob: data.date_of_birth || "",
                    gender: data.gender || "Male",
                    whatsapp: data.whatsapp_link || "",
                    panName: data.pan_name || "",
                    pan: data.pan_number || "",
                    gst: data.gst_applicable ? "Yes" : "No"
                }));
            }

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    // SAVE ADDRESS
    const handleAddressSave = async (e) => {
        e.preventDefault();

        setSaving(true);
        setMessage("");
        setError("");

        try {
            const payload = {
                house: address.house.trim(),
                area: address.area.trim(),
                landmark: address.landmark.trim(),
                pin_code: address.pinCode.trim(),
                locality: address.locality.trim(),
                city: address.city.trim(),
                state: address.state
            };

            const response = await API.put(
                "applicants/address/",
                payload
            );

            setMessage(
                response.data.message ||
                "Address saved successfully."
            );

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    // SAVE PASSWORD
    const handlePasswordSave = async (e) => {
        e.preventDefault();

        setMessage("");
        setError("");

        if (
            passwordData.newPassword !==
            passwordData.confirmPassword
        ) {
            setError(
                "New Password and Confirm Password do not match."
            );
            return;
        }

        if (passwordData.newPassword.length < 8) {
            setError(
                "Password must contain at least 8 characters."
            );
            return;
        }

        setSaving(true);

        try {
            const response = await API.post(
                "applicants/change-password/",
                {
                    current_password: passwordData.currentPassword,
                    new_password: passwordData.newPassword
                }
            );

            setMessage(
                response.data.message ||
                "Password updated successfully."
            );

            setPasswordData({
                currentPassword: "",
                newPassword: "",
                confirmPassword: ""
            });

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    // SAVE NOTIFICATIONS
    const handleNotificationSave = async () => {
        setSaving(true);
        setMessage("");
        setError("");

        try {
            const payload = {
                email_notifications: notifications.email,
                sms_notifications: notifications.sms,
                whatsapp_notifications: notifications.whatsapp
            };

            const response = await API.patch(
                "applicants/notifications/",
                payload
            );

            setMessage(
                response.data.message ||
                "Notification preferences updated successfully."
            );

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    // FORGOT PASSWORD
    const handleForgotPassword = () => {
        setMessage("");
        setError(
            "For password recovery, use the OTP login option with your registered email."
        );
    };

    return (
        <div className="my-account-page">

            {/* ACCOUNT TABS */}
            <div className="account-tabs" role="tablist" aria-label="Account setup steps">
                {tabs.map((tab, index) => (
                    <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === tab}
                        className={
                            activeTab === tab ? "active" : index < tabs.indexOf(activeTab) ? "completed-step" : ""
                        }
                        onClick={() => {
                            setActiveTab(tab);
                            setMessage("");
                            setError("");
                        }}
                    >
                        <span className="account-step-num" aria-hidden="true">
                            {index < tabs.indexOf(activeTab) ? "✓" : index + 1}
                        </span>
                        <span className="account-step-label">{tab}</span>
                    </button>
                ))}
            </div>

            {/* LOADING ANIMATION */}
            {loading && (
                <div className="account-loading" role="status" aria-live="polite">
                    <div className="account-loader-header">
                        <div className="account-spinner" aria-hidden="true">
                            <span />
                        </div>
                        <div>
                            <strong>Loading account details</strong>
                            <p>Fetching your ZayloPe profile securely...</p>
                        </div>
                    </div>

                    <div className="account-skeleton-card" aria-hidden="true">
                        <div className="skeleton-avatar" />
                        <div className="skeleton-line skeleton-short" />
                        <div className="skeleton-line" />
                        <div className="skeleton-line skeleton-short" />
                        <div className="skeleton-line" />
                        <div className="skeleton-line skeleton-btn" />
                    </div>
                </div>
            )}

            {/* SUCCESS MESSAGE */}
            {!loading && message && (
                <div
                    className="account-success-message"
                    role="status"
                >
                    {message}
                </div>
            )}

            {/* ERROR MESSAGE */}
            {!loading && error && (
                <div
                    className="account-error-message"
                    role="alert"
                >
                    {error}
                </div>
            )}

            {!loading && (
                <>
                    {/* PROFILE TAB */}
                    {activeTab === "Profile" && (
                        <form
                            className="account-profile-form"
                            onSubmit={handleSave}
                        >
                            <div className="account-avatar-wrap">
                                <input
                                    ref={avatarInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleAvatarUpload}
                                    style={{ display: "none" }}
                                    aria-label="Choose profile picture from gallery"
                                />
                                <button
                                    type="button"
                                    className="account-avatar account-avatar-trigger"
                                    onClick={() => avatarInputRef.current?.click()}
                                    title="Change profile picture"
                                    aria-label="Change profile picture"
                                >
                                    <UserAvatar genderOverride={profile.gender} alt={profile.name || "Profile avatar"} />
                                </button>
                                <div className="account-avatar-badges">
                                    <button
                                        type="button"
                                        className="account-avatar-camera"
                                        onClick={() => avatarInputRef.current?.click()}
                                        title="Choose from gallery"
                                        aria-label="Choose from gallery"
                                    >
                                        <Camera size={14} aria-hidden="true" />
                                    </button>
                                    {hasCustomAvatar && (
                                        <button
                                            type="button"
                                            className="account-avatar-clear"
                                            onClick={handleAvatarRemove}
                                            title="Use default avatar"
                                            aria-label="Use default avatar"
                                        >
                                            <X size={13} aria-hidden="true" />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* MEMBERSHIP ID */}
                            <div className="account-membership-id">
                                <span className="membership-label">
                                    Membership ID
                                </span>

                                <div className="membership-value">
                                    <strong>
                                        {profile.membershipId ||
                                            "Not activated"}
                                    </strong>

                                    {profile.membershipId && (
                                        <button
                                            type="button"
                                            className="membership-copy-btn"
                                            onClick={handleCopyMembershipId}
                                        >
                                            Copy
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="account-fields">

                                <label htmlFor="profile-name">
                                    Name
                                </label>
                                <input
                                    id="profile-name"
                                    type="text"
                                    name="name"
                                    autoComplete="name"
                                    value={profile.name}
                                    onChange={handleChange}
                                    required
                                />

                                <label htmlFor="profile-email">
                                    Email
                                </label>
                                <input
                                    id="profile-email"
                                    type="email"
                                    name="email"
                                    autoComplete="email"
                                    value={profile.email}
                                    readOnly
                                />

                                <label htmlFor="profile-phone">
                                    Phone Number
                                </label>
                                <input
                                    id="profile-phone"
                                    type="tel"
                                    name="phone"
                                    autoComplete="tel"
                                    value={profile.phone}
                                    onChange={handleChange}
                                    placeholder="Phone Number"
                                />

                                <label htmlFor="profile-dob">
                                    Date of Birth
                                </label>
                                <input
                                    id="profile-dob"
                                    type="date"
                                    name="dob"
                                    autoComplete="bday"
                                    value={profile.dob}
                                    onChange={handleChange}
                                />

                                <label>Gender</label>

                                <div className="account-gender">
                                    {["Male", "Female"].map((gender) => (
                                        <label
                                            key={gender}
                                            htmlFor={`gender-${gender.toLowerCase()}`}
                                        >
                                            <input
                                                id={`gender-${gender.toLowerCase()}`}
                                                type="radio"
                                                name="gender"
                                                value={gender}
                                                checked={
                                                    profile.gender === gender
                                                }
                                                onChange={handleChange}
                                            />
                                            {gender}
                                        </label>
                                    ))}
                                </div>

                                <label htmlFor="profile-whatsapp">
                                    WhatsApp Link
                                </label>
                                <input
                                    id="profile-whatsapp"
                                    type="url"
                                    name="whatsapp"
                                    autoComplete="url"
                                    value={profile.whatsapp}
                                    onChange={handleChange}
                                    placeholder="https://wa.me/91XXXXXXXXXX"
                                />

                                <p className="account-note">
                                    *Note: PAN should belong to the same user
                                    as the bank account details provided by you.
                                    PAN once added cannot be edited.
                                </p>

                                <label htmlFor="profile-pan-name">
                                    Name as per PAN *
                                </label>
                                <input
                                    id="profile-pan-name"
                                    type="text"
                                    name="panName"
                                    autoComplete="off"
                                    value={profile.panName}
                                    onChange={handleChange}
                                    required
                                />

                                <label htmlFor="profile-pan">
                                    PAN Number *
                                </label>
                                <input
                                    id="profile-pan"
                                    type="text"
                                    name="pan"
                                    autoComplete="off"
                                    value={profile.pan}
                                    onChange={handlePanChange}
                                    placeholder="ABCDE1234F"
                                    maxLength={10}
                                    pattern="[A-Z]{5}[0-9]{4}[A-Z]"
                                    title="Enter a valid PAN number, for example ABCDE1234F"
                                    style={{
                                        textTransform: "uppercase"
                                    }}
                                    required
                                />

                                <p>Applicable TDS rate is 1%</p>

                                <label htmlFor="profile-gst">
                                    GST Applicable
                                </label>
                                <select
                                    id="profile-gst"
                                    name="gst"
                                    value={profile.gst}
                                    onChange={handleChange}
                                >
                                    <option value="No">No</option>
                                    <option value="Yes">Yes</option>
                                </select>

                                <button
                                    type="submit"
                                    className="account-save"
                                    disabled={saving}
                                >
                                    {saving ? "Saving..." : "Save"}
                                </button>

                            </div>
                        </form>
                    )}

                    {/* ADDRESS TAB */}
                    {activeTab === "Address" && (
                        <div className="account-address-section">

                            <h2>Address Details</h2>

                            <p className="account-address-description">
                                Please provide your personal address. This
                                address is required for raising payouts and invoices.
                            </p>

                            <form
                                className="account-address-form"
                                onSubmit={handleAddressSave}
                            >
                                <label htmlFor="address-house">
                                    House / Flat / Building / Street *
                                </label>
                                <input
                                    id="address-house"
                                    type="text"
                                    name="house"
                                    autoComplete="address-line1"
                                    value={address.house}
                                    onChange={handleAddressChange}
                                    placeholder="House / Flat / Building / Street *"
                                    required
                                />

                                <label htmlFor="address-area">
                                    Area / Street / Sector *
                                </label>
                                <input
                                    id="address-area"
                                    type="text"
                                    name="area"
                                    autoComplete="address-line2"
                                    value={address.area}
                                    onChange={handleAddressChange}
                                    placeholder="Area / Street / Sector *"
                                    required
                                />

                                <label htmlFor="address-landmark">
                                    Landmark
                                </label>
                                <input
                                    id="address-landmark"
                                    type="text"
                                    name="landmark"
                                    value={address.landmark}
                                    onChange={handleAddressChange}
                                    placeholder="Landmark"
                                />

                                <label htmlFor="address-pin">
                                    PIN Code *
                                </label>
                                <input
                                    id="address-pin"
                                    type="text"
                                    name="pinCode"
                                    autoComplete="postal-code"
                                    value={address.pinCode}
                                    onChange={(e) => {
                                        const value = e.target.value
                                            .replace(/\D/g, "")
                                            .slice(0, 6);

                                        setAddress((prev) => ({
                                            ...prev,
                                            pinCode: value
                                        }));
                                    }}
                                    placeholder="PIN Code *"
                                    inputMode="numeric"
                                    pattern="[0-9]{6}"
                                    title="Enter a valid 6-digit PIN Code"
                                    required
                                />

                                <label htmlFor="address-locality">
                                    Locality *
                                </label>
                                <input
                                    id="address-locality"
                                    type="text"
                                    name="locality"
                                    autoComplete="address-level3"
                                    value={address.locality}
                                    onChange={handleAddressChange}
                                    placeholder="Locality *"
                                    required
                                />

                                <label htmlFor="address-city">
                                    City / District *
                                </label>
                                <input
                                    id="address-city"
                                    type="text"
                                    name="city"
                                    autoComplete="address-level2"
                                    value={address.city}
                                    onChange={handleAddressChange}
                                    placeholder="City / District *"
                                    required
                                />

                                <label htmlFor="address-state">
                                    State *
                                </label>
                                <select
                                    id="address-state"
                                    name="state"
                                    autoComplete="address-level1"
                                    value={address.state}
                                    onChange={handleAddressChange}
                                    required
                                >
                                    <option value="">State *</option>

                                    {states.map((state) => (
                                        <option key={state} value={state}>
                                            {state}
                                        </option>
                                    ))}
                                </select>

                                <button
                                    type="submit"
                                    className="account-address-save"
                                    disabled={saving}
                                >
                                    {saving ? "Saving..." : "Save Address"}
                                </button>

                            </form>
                        </div>
                    )}

                    {/* MANAGE PASSWORD TAB */}
                    {activeTab === "Manage Password" && (
                        <div className="account-password-section">

                            <h2>Change Password</h2>

                            <form onSubmit={handlePasswordSave}>

                                <label htmlFor="current-password">
                                    Current Password
                                </label>
                                <input
                                    id="current-password"
                                    type="password"
                                    name="currentPassword"
                                    autoComplete="current-password"
                                    value={passwordData.currentPassword}
                                    onChange={handlePasswordChange}
                                    placeholder="Current Password (if already set)"
                                />

                                <label htmlFor="new-password">
                                    New Password
                                </label>
                                <input
                                    id="new-password"
                                    type="password"
                                    name="newPassword"
                                    autoComplete="new-password"
                                    value={passwordData.newPassword}
                                    onChange={handlePasswordChange}
                                    placeholder="New Password"
                                    minLength="8"
                                    required
                                />

                                <label htmlFor="confirm-password">
                                    Confirm Password
                                </label>
                                <input
                                    id="confirm-password"
                                    type="password"
                                    name="confirmPassword"
                                    autoComplete="new-password"
                                    value={passwordData.confirmPassword}
                                    onChange={handlePasswordChange}
                                    placeholder="Confirm Password"
                                    minLength="8"
                                    required
                                />

                                <div className="account-forgot-password">
                                    <button
                                        type="button"
                                        onClick={handleForgotPassword}
                                    >
                                        forgot password
                                    </button>
                                </div>

                                <button
                                    type="submit"
                                    className="account-password-save"
                                    disabled={saving}
                                >
                                    {saving ? "Saving..." : "Save"}
                                </button>

                            </form>
                        </div>
                    )}

                    {/* MY NOTIFICATIONS TAB */}
                    {activeTab === "My Notifications" && (
                        <div className="account-notifications-section">

                            <h3>
                                Transaction Updates

                                <span
                                    className="notification-info"
                                    title="Choose how you want to receive transaction updates"
                                >
                                    i
                                </span>
                            </h3>

                            <div className="notification-card">

                                <div className="notification-row">
                                    <label htmlFor="notification-email">
                                        Email
                                    </label>

                                    <label className="notification-switch">
                                        <input
                                            id="notification-email"
                                            type="checkbox"
                                            name="email"
                                            checked={notifications.email}
                                            onChange={handleNotificationChange}
                                        />
                                        <span className="notification-slider"></span>
                                    </label>
                                </div>

                                <div className="notification-row">
                                    <label htmlFor="notification-sms">
                                        SMS
                                    </label>

                                    <label className="notification-switch">
                                        <input
                                            id="notification-sms"
                                            type="checkbox"
                                            name="sms"
                                            checked={notifications.sms}
                                            onChange={handleNotificationChange}
                                        />
                                        <span className="notification-slider"></span>
                                    </label>
                                </div>

                                <div className="notification-row">
                                    <label htmlFor="notification-whatsapp">
                                        WhatsApp
                                    </label>

                                    <label className="notification-switch">
                                        <input
                                            id="notification-whatsapp"
                                            type="checkbox"
                                            name="whatsapp"
                                            checked={notifications.whatsapp}
                                            onChange={handleNotificationChange}
                                        />
                                        <span className="notification-slider"></span>
                                    </label>
                                </div>

                                <button
                                    type="button"
                                    className="account-save"
                                    onClick={handleNotificationSave}
                                    disabled={saving}
                                >
                                    {saving ? "Saving..." : "Save Preferences"}
                                </button>

                            </div>
                        </div>
                    )}

                    {/* OTHER ACCOUNT TABS */}
                    {activeTab !== "Profile" &&
                        activeTab !== "Address" &&
                        activeTab !== "Manage Password" &&
                        activeTab !== "My Notifications" && (

                            <div className="account-coming-soon">
                                <h2>{activeTab}</h2>

                                <p>
                                    This section will be implemented next.
                                </p>
                            </div>
                        )}
                </>
            )}

        </div>
    );
}
