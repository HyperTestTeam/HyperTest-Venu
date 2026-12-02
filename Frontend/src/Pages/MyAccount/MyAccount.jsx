
import { useState, useEffect } from "react";
import API from "../../Services/api";
import "./MyAccount.css";

export default function MyAccount() {
    const [activeTab, setActiveTab] = useState("Profile");

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    // PROFILE STATE
    const [profile, setProfile] = useState({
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
    const [address, setAddress] = useState({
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
    const [notifications, setNotifications] = useState({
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

        return "Something went wrong. Please try again.";
    };

    // LOAD ACCOUNT INFORMATION
    useEffect(() => {
        let isMounted = true;

        const loadAccountData = async () => {
            setLoading(true);
            setError("");

            try {
                const results = await Promise.allSettled([
                    API.get("applicants/my-account/"),
                    API.get("applicants/address/"),
                    API.get("applicants/notifications/")
                ]);

                if (!isMounted) return;

                // PROFILE DATA
                if (results[0].status === "fulfilled") {
                    const data = results[0].value.data;

                    setProfile({
                        name: data.full_name || "",
                        email: data.email || "",
                        phone: data.mobile_number || "",
                        dob: data.date_of_birth || "",
                        gender: data.gender || "Male",
                        whatsapp: data.whatsapp_link || "",
                        panName: data.pan_name || "",
                        pan: data.pan_number || "",
                        gst: data.gst_applicable ? "Yes" : "No"
                    });
                } else {
                    setError(getErrorMessage(results[0].reason));
                }

                // ADDRESS DATA
                if (results[1].status === "fulfilled") {
                    const data = results[1].value.data;

                    setAddress({
                        house: data.house || "",
                        area: data.area || "",
                        landmark: data.landmark || "",
                        pinCode: data.pin_code || "",
                        locality: data.locality || "",
                        city: data.city || "",
                        state: data.state || ""
                    });
                }

                // NOTIFICATION DATA
                if (results[2].status === "fulfilled") {
                    const data = results[2].value.data;

                    setNotifications({
                        email: data.email_notifications ?? true,
                        sms: data.sms_notifications ?? false,
                        whatsapp: data.whatsapp_notifications ?? false
                    });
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
    }, []);

    // PROFILE INPUT HANDLER
    const handleChange = (e) => {
        const { name, value } = e.target;
        let sanitizedValue = value;

        if (name === "name" || name === "panName") {
            sanitizedValue = value.replace(/[^a-zA-Z\s.]/g, "");
        } else if (name === "phone") {
            sanitizedValue = value.replace(/\D/g, "").slice(0, 10);
        }

        setProfile((prev) => ({
            ...prev,
            [name]: sanitizedValue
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

        const cleanName = profile.name.trim();
        const cleanPhone = profile.phone.trim();
        const cleanWhatsapp = profile.whatsapp.trim();
        const cleanPanName = profile.panName.trim();
        const cleanPan = profile.pan.trim().toUpperCase();

        if (!/^[a-zA-Z\s.]{2,}$/.test(cleanName)) {
            setError("Please enter a valid full name (at least 2 letters).");
            setSaving(false);
            return;
        }

        if (cleanPhone && !/^\d{10}$/.test(cleanPhone)) {
            setError("Please enter a valid 10-digit phone number.");
            setSaving(false);
            return;
        }

        if (profile.dob) {
            const dobDate = new Date(profile.dob);
            const today = new Date();
            if (Number.isNaN(dobDate.getTime()) || dobDate > today) {
                setError("Date of birth cannot be in the future.");
                setSaving(false);
                return;
            }
            const ageDiff = today.getFullYear() - dobDate.getFullYear();
            const monthDiff = today.getMonth() - dobDate.getMonth();
            const exactAge =
                monthDiff < 0 || (monthDiff === 0 && today.getDate() < dobDate.getDate())
                    ? ageDiff - 1
                    : ageDiff;
            if (exactAge < 18) {
                setError("You must be at least 18 years old.");
                setSaving(false);
                return;
            }
        }

        if (!["Male", "Female"].includes(profile.gender)) {
            setError("Please select a valid gender.");
            setSaving(false);
            return;
        }

        if (
            cleanWhatsapp &&
            !/^https:\/\/(wa\.me\/\d{10,15}|(api|chat)\.whatsapp\.com\/.+)$/.test(cleanWhatsapp)
        ) {
            setError("Enter a valid WhatsApp link (e.g. https://wa.me/91XXXXXXXXXX).");
            setSaving(false);
            return;
        }

        if (!/^[a-zA-Z\s.]{2,}$/.test(cleanPanName)) {
            setError("Please enter a valid Name as per PAN.");
            setSaving(false);
            return;
        }

        const panPattern = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

        if (!panPattern.test(cleanPan)) {
            setError("Enter a valid 10-character PAN number (ABCDE1234F).");
            setSaving(false);
            return;
        }

        if (!["Yes", "No"].includes(profile.gst)) {
            setError("Please select whether GST is applicable.");
            setSaving(false);
            return;
        }

        try {
            const payload = {
                full_name: cleanName,
                mobile_number: cleanPhone,
                date_of_birth: profile.dob || null,
                gender: profile.gender,
                whatsapp_link: cleanWhatsapp,
                pan_name: cleanPanName,
                pan_number: cleanPan,
                gst_applicable: profile.gst === "Yes"
            };

            const response = await API.patch(
                "applicants/my-account/",
                payload
            );

            setMessage(
                response.data.message || "Profile updated successfully."
            );

            if (response.data.profile) {
                const data = response.data.profile;

                setProfile((prev) => ({
                    ...prev,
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
                response.data.message || "Address saved successfully."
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
            setError("New Password and Confirm Password do not match.");
            return;
        }

        if (passwordData.newPassword.length < 8) {
            setError("Password must contain at least 8 characters.");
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
                response.data.message || "Password updated successfully."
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

            {/* ACCOUNT STEP TABS */}
            <div className="account-tabs" role="tablist" aria-label="Account setup steps">
                {tabs.map((tab, index) => {
                    const activeIndex = tabs.indexOf(activeTab);
                    const isActive = activeTab === tab;
                    const isCompleted = index < activeIndex;

                    return (
                        <button
                            key={tab}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            className={[
                                isActive ? "active" : "",
                                isCompleted ? "completed-step" : "",
                            ]
                                .filter(Boolean)
                                .join(" ")}
                            onClick={() => {
                                setActiveTab(tab);
                                setMessage("");
                                setError("");
                            }}
                        >
                            <span className="account-step-num" aria-hidden="true">
                                {isCompleted ? "✓" : index + 1}
                            </span>
                            <span className="account-step-label">{tab}</span>
                        </button>
                    );
                })}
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
                            <div className="account-avatar">
                                👤
                            </div>

                            <div className="account-fields">

                                <label>Name</label>
                                <input
                                    type="text"
                                    name="name"
                                    value={profile.name}
                                    onChange={handleChange}
                                    required
                                />

                                <label>Email</label>
                                <input
                                    type="email"
                                    name="email"
                                    value={profile.email}
                                    readOnly
                                />

                                <label>Phone Number</label>
                                <input
                                    type="tel"
                                    name="phone"
                                    value={profile.phone}
                                    onChange={handleChange}
                                    placeholder="Phone Number"
                                />

                                <label>Date of Birth</label>
                                <input
                                    type="date"
                                    name="dob"
                                    value={profile.dob}
                                    onChange={handleChange}
                                />

                                <label>Gender</label>

                                <div className="account-gender">
                                    {["Male", "Female"].map((gender) => (
                                        <label key={gender}>
                                            <input
                                                type="radio"
                                                name="gender"
                                                value={gender}
                                                checked={profile.gender === gender}
                                                onChange={handleChange}
                                            />
                                            {gender}
                                        </label>
                                    ))}
                                </div>

                                <label>WhatsApp Link</label>
                                <input
                                    type="url"
                                    name="whatsapp"
                                    value={profile.whatsapp}
                                    onChange={handleChange}
                                    placeholder="https://wa.me/91XXXXXXXXXX"
                                />

                                <p className="account-note">
                                    *Note: PAN should belong to the same user
                                    as the bank account details provided by you.
                                    PAN once added cannot be edited.
                                </p>

                                <label>Name as per PAN *</label>
                                <input
                                    type="text"
                                    name="panName"
                                    value={profile.panName}
                                    onChange={handleChange}
                                    required
                                />

                                <label>PAN Number *</label>
                                <input
                                    type="text"
                                    name="pan"
                                    value={profile.pan}
                                    onChange={handlePanChange}
                                    placeholder="ABCDE1234F"
                                    maxLength={10}
                                    pattern="[A-Z]{5}[0-9]{4}[A-Z]"
                                    title="Enter a valid PAN number, for example ABCDE1234F"
                                    style={{ textTransform: "uppercase" }}
                                    required
                                />

                                <p>Applicable TDS rate is 1%</p>

                                <label>GST Applicable</label>
                                <select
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
                                <input
                                    type="text"
                                    name="house"
                                    value={address.house}
                                    onChange={handleAddressChange}
                                    placeholder="House / Flat / Building / Street *"
                                    required
                                />

                                <input
                                    type="text"
                                    name="area"
                                    value={address.area}
                                    onChange={handleAddressChange}
                                    placeholder="Area / Street / Sector *"
                                    required
                                />

                                <input
                                    type="text"
                                    name="landmark"
                                    value={address.landmark}
                                    onChange={handleAddressChange}
                                    placeholder="Landmark"
                                />

                                <input
                                    type="text"
                                    name="pinCode"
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

                                <input
                                    type="text"
                                    name="locality"
                                    value={address.locality}
                                    onChange={handleAddressChange}
                                    placeholder="Locality *"
                                    required
                                />

                                <input
                                    type="text"
                                    name="city"
                                    value={address.city}
                                    onChange={handleAddressChange}
                                    placeholder="City / District *"
                                    required
                                />

                                <select
                                    name="state"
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

                                <input
                                    type="password"
                                    name="currentPassword"
                                    value={passwordData.currentPassword}
                                    onChange={handlePasswordChange}
                                    placeholder="Current Password (if already set)"
                                    autoComplete="current-password"
                                />

                                <input
                                    type="password"
                                    name="newPassword"
                                    value={passwordData.newPassword}
                                    onChange={handlePasswordChange}
                                    placeholder="New Password"
                                    autoComplete="new-password"
                                    minLength="8"
                                    required
                                />

                                <input
                                    type="password"
                                    name="confirmPassword"
                                    value={passwordData.confirmPassword}
                                    onChange={handlePasswordChange}
                                    placeholder="Confirm Password"
                                    autoComplete="new-password"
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
                                    <span>Email</span>

                                    <label className="notification-switch">
                                        <input
                                            type="checkbox"
                                            name="email"
                                            checked={notifications.email}
                                            onChange={handleNotificationChange}
                                        />
                                        <span className="notification-slider"></span>
                                    </label>
                                </div>

                                <div className="notification-row">
                                    <span>SMS</span>

                                    <label className="notification-switch">
                                        <input
                                            type="checkbox"
                                            name="sms"
                                            checked={notifications.sms}
                                            onChange={handleNotificationChange}
                                        />
                                        <span className="notification-slider"></span>
                                    </label>
                                </div>

                                <div className="notification-row">
                                    <span>WhatsApp</span>

                                    <label className="notification-switch">
                                        <input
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
