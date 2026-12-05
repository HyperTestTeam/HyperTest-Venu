import { Link } from "react-router-dom";
import Navbar from "../../Components/Navbar/Navbar";
import Footer from "../../Components/Footer/Footer";
import "./PrivacyPolicy.css";

const SECTIONS = [
    {
        title: "1. Information We Collect",
        items: [
            "Account & Registration Details: Full name, email address, and mobile number provided when registering or signing in on ZayloPe.",
            "Verification & Security Records: One-Time Passwords (OTPs) are stored only as cryptographic hashes with a short 5-minute expiry window to verify your email address.",
            "Google Sign-In Information: When you choose to sign in with Google, we receive your basic profile details (name and email address) solely to authenticate your account.",
            "Payment Metadata: Registration fee payments are processed through Razorpay. We store transaction references and payment status, and never store raw card numbers, CVV, or UPI PINs.",
        ],
    },
    {
        title: "2. How We Use Your Information",
        items: [
            "To create and verify your ZayloPe applicant account and prevent duplicate or unauthorized registrations.",
            "To send transactional One-Time Password (OTP) emails required for registration and login verification.",
            "To process and verify registration payments and maintain accurate transaction records.",
            "To respond to support inquiries and protect the platform against fraud or abuse.",
        ],
    },
    {
        title: "3. Google API Services & Limited Use",
        items: [
            "ZayloPe uses Google OAuth 2.0 solely for user authentication (Google Sign-In) and to send user-requested transactional OTP verification emails through the Gmail API.",
            "ZayloPe does not read, scan, store, or share the contents of your personal Gmail inbox.",
            "ZayloPe's use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
        ],
    },
    {
        title: "4. Data Sharing & Third-Party Services",
        items: [
            "We do not sell, rent, or trade your personal information to third parties or advertisers.",
            "Information is shared only with trusted infrastructure and payment providers (such as Razorpay for payment processing and Google for authentication/email delivery) strictly as needed to operate ZayloPe.",
        ],
    },
    {
        title: "5. Data Security & Retention",
        items: [
            "All communication between your browser, ZayloPe servers, and integrated APIs is encrypted in transit using HTTPS/TLS.",
            "OTP codes are cryptographically hashed and expire automatically after 5 minutes.",
            "We retain account and payment records only for as long as needed to provide our services or comply with legal and accounting obligations.",
        ],
    },
    {
        title: "6. Your Rights & Contact Information",
        items: [
            "You may request access to, correction of, or deletion of your personal data, or revoke Google OAuth permissions at any time from your Google Account Security settings.",
            "If you have any questions about this Privacy Policy or your data, contact us at support@zaylope.com or +91 87546 49852.",
        ],
    },
];

export default function PrivacyPolicy() {
    return (
        <div className="privacy-page">
            <Navbar />

            <section className="privacy-hero">
                <div className="privacy-hero-inner">
                    <span className="privacy-tag">LEGAL &amp; DATA PROTECTION</span>
                    <h1>
                        Privacy <span>Policy</span>
                    </h1>
                    <p>
                        How ZayloPe collects, uses, protects, and handles your personal
                        information, OTP verification data, and Google account permissions.
                    </p>
                    <p className="privacy-updated">Last updated: December 1, 2026</p>
                </div>
            </section>

            <main className="privacy-content">
                <div className="privacy-container">
                    <div className="privacy-intro-card">
                        <p>
                            Welcome to <strong>ZayloPe</strong>. Protecting your privacy is
                            essential to us. This Privacy Policy explains what information we
                            collect when you use our website, register an account, verify your
                            email via OTP, or complete a payment, and how we keep that
                            information safe.
                        </p>
                    </div>

                    <div className="privacy-sections">
                        {SECTIONS.map((section) => (
                            <section key={section.title} className="privacy-card">
                                <h2>{section.title}</h2>
                                <ul>
                                    {section.items.map((item) => (
                                        <li key={item}>{item}</li>
                                    ))}
                                </ul>
                            </section>
                        ))}
                    </div>

                    <div className="privacy-actions">
                        <Link to="/" className="privacy-home-btn">
                            ← Back to Home
                        </Link>
                        <Link to="/register" className="privacy-register-btn">
                            Continue to Registration
                        </Link>
                    </div>
                </div>
            </main>

            <Footer />
        </div>
    );
}
