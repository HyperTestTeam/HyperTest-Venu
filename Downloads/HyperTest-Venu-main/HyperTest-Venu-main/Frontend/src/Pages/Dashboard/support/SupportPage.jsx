import { Link } from 'react-router-dom';
import { ROUTES, affiliatePath, supportContact } from '../DashboardCompat';

export default function SupportPage() {
  const phoneLink = supportContact.phone.replace(/\s+/g, '');

  return (
    <>
      <div className="af-page-heading">
        <h1>A little help goes a long way.</h1>
        <p>Questions about your membership or getting started? We’re here to help.</p>
      </div>
      <div className="af-support-grid">
        <section className="af-panel">
          <h2>Contact ZayloPe</h2>
          <p><a href={`mailto:${supportContact.email}`}>{supportContact.email}</a></p>
          <p><a href={`tel:${phoneLink}`}>{supportContact.phone}</a></p>
          <p>Please keep OTPs, banking information and identity documents out of support messages.</p>
        </section>
        <section className="af-panel">
          <h2>Useful places</h2>
          <p><Link to={affiliatePath('learning')}>Learning Centre →</Link></p>
          <p><Link to={ROUTES.membership}>Membership information →</Link></p>
          <p><Link to={`${ROUTES.membership}#membership-faq`}>Membership FAQs →</Link></p>
          <h3>Terms & privacy</h3>
          <p>Approved standalone policy pages are not configured. Contact support for applicable terms and privacy information.</p>
        </section>
      </div>
    </>
  );
}
