import { Headset, Mail, Phone, ShieldCheck } from 'lucide-react';
import { supportContact } from '../DashboardCompat';
import './SupportPage.css';

export default function SupportPage() {
  return <div className="zp-contact-page">
    <header className="zp-contact-top"><h1>Contact Us</h1></header>
      <aside className="zp-contact-card zp-customer-support" aria-labelledby="customer-support-heading">
        <span className="zp-contact-headset"><Headset size={30} aria-hidden="true" /></span>
        <h2 id="customer-support-heading">Customer Support</h2>
        <p className="zp-contact-description">Need assistance? We're here to help.</p>
        <div className="zp-contact-methods">
          <a className="zp-contact-method" href={`mailto:${supportContact.email}`}><Mail size={24} aria-hidden="true" /><h3>Email Support</h3><span>{supportContact.email}</span></a>
          <a className="zp-contact-method" href={`tel:${supportContact.phone.replace(/\s+/g, '')}`}><Phone size={24} aria-hidden="true" /><h3>Phone Support</h3><span>{supportContact.phone}</span></a>
        </div>
        <section className="zp-contact-security" aria-labelledby="contact-security-heading"><ShieldCheck size={22} aria-hidden="true" /><h3 id="contact-security-heading">Your security matters</h3><p>Never share your password, OTP, UPI PIN or sensitive banking information.</p></section>
      </aside>
  </div>;
}
