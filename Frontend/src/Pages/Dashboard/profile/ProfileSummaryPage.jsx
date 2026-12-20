import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES, affiliatePath } from '../DashboardCompat';
import { clearAuthSession } from '../DashboardCompat';
import './profile-summary.css';

const accountTabs = ['Profile', 'Address', 'Manage Password', 'My Notifications'];
const demoSaveMessage = 'Preview only. These account changes are not saved.';
const indianStates = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
  'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands',
  'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

function getErrorMessage(error) {
  if (error?.response?.status === 401) return 'Your session has expired. Please log in again.';
  const data = error?.response?.data;
  if (typeof data?.error === 'string') return data.error;
  if (typeof data?.detail === 'string') return data.detail;
  if (Array.isArray(data?.error)) return data.error.join(', ');
  if (data && typeof data === 'object') {
    const firstError = Object.values(data).flat().find(value => typeof value === 'string');
    if (firstError) return firstError;
  }
  return 'Something went wrong. Please try again.';
}

function getProfile(data, fallback) {
  return {
    name: data.full_name ?? fallback.name,
    email: data.email ?? fallback.email,
    phone: data.mobile_number || '',
    dob: data.date_of_birth || '',
    gender: data.gender || 'Male',
    whatsapp: data.whatsapp_link || '',
    panName: data.pan_name || '',
    pan: data.pan_number || '',
    gst: data.gst_applicable ? 'Yes' : 'No',
  };
}

export default function ProfileSummaryPage({ context, name, membership, demoMode = false }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('Profile');
  const [profile, setProfile] = useState(() => ({
    name,
    email: context.email || '',
    phone: '',
    dob: '',
    gender: 'Male',
    whatsapp: '',
    panName: '',
    pan: '',
    gst: 'No',
  }));
  const [address, setAddress] = useState({
    house: '', area: '', landmark: '', pinCode: '', locality: '', city: '', state: '',
  });
  const [password, setPassword] = useState({
    currentPassword: '', newPassword: '', confirmPassword: '',
  });
  const [notifications, setNotifications] = useState({ email: true, sms: false, whatsapp: false });
  const [loading, setLoading] = useState(!demoMode);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const handleExpiredSession = saveError => {
    if (saveError?.response?.status !== 401) return false;
    clearAuthSession(sessionStorage);
    navigate(ROUTES.login, { replace: true });
    return true;
  };

  useEffect(() => {
    let active = true;
    if (demoMode) {
      return () => {
        active = false;
      };
    }

    import('../services/accountService')
      .then(({ getAccount, getAddress, getNotifications }) =>
        Promise.allSettled([getAccount(), getAddress(), getNotifications()])
      )
      .then(results => {
        if (!active) return;
        const expired = results.some(result =>
          result.status === 'rejected' && result.reason?.response?.status === 401
        );
        if (expired) {
          clearAuthSession(sessionStorage);
          navigate(ROUTES.login, { replace: true });
          return;
        }
        const failures = [];
        if (results[0].status === 'fulfilled') {
          setProfile(current => getProfile(results[0].value?.data || {}, current));
        } else {
          failures.push(`Profile: ${getErrorMessage(results[0].reason)}`);
        }
        if (results[1].status === 'fulfilled') {
          const data = results[1].value?.data || {};
          setAddress({
            house: data.house || '',
            area: data.area || '',
            landmark: data.landmark || '',
            pinCode: data.pin_code || '',
            locality: data.locality || '',
            city: data.city || '',
            state: data.state || '',
          });
        } else {
          failures.push(`Address: ${getErrorMessage(results[1].reason)}`);
        }
        if (results[2].status === 'fulfilled') {
          const data = results[2].value?.data || {};
          setNotifications({
            email: data.email_notifications ?? true,
            sms: data.sms_notifications ?? false,
            whatsapp: data.whatsapp_notifications ?? false,
          });
        } else {
          failures.push(`Notifications: ${getErrorMessage(results[2].reason)}`);
        }
        setLoadError(failures.join(' '));
      })
      .catch(loadError => {
        if (active) setLoadError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [demoMode, navigate]);

  const updateProfileField = event => {
    const { name: field, value } = event.target;
    setProfile(current => ({ ...current, [field]: value }));
  };

  const saveProfile = async event => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    if (profile.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(profile.pan)) {
      setError('Enter a valid 10-character PAN number (ABCDE1234F).');
      setSaving(false);
      return;
    }
    if (demoMode) {
      setMessage(demoSaveMessage);
      setSaving(false);
      return;
    }
    try {
      const { updateAccount } = await import('../services/accountService');
      const response = await updateAccount({
        full_name: profile.name.trim(),
        mobile_number: profile.phone.trim(),
        date_of_birth: profile.dob || null,
        gender: profile.gender,
        whatsapp_link: profile.whatsapp.trim(),
        pan_name: profile.panName.trim(),
        pan_number: profile.pan.trim().toUpperCase(),
        gst_applicable: profile.gst === 'Yes',
      });
      setMessage(response?.data?.message || 'Profile updated successfully.');
      if (response?.data?.profile) {
        setProfile(current => getProfile(response.data.profile, current));
      }
    } catch (saveError) {
      if (!handleExpiredSession(saveError)) setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const saveAddress = async event => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    if (demoMode) {
      setMessage(demoSaveMessage);
      setSaving(false);
      return;
    }
    try {
      const { updateAddress } = await import('../services/accountService');
      const response = await updateAddress({
        house: address.house.trim(),
        area: address.area.trim(),
        landmark: address.landmark.trim(),
        pin_code: address.pinCode.trim(),
        locality: address.locality.trim(),
        city: address.city.trim(),
        state: address.state,
      });
      setMessage(response?.data?.message || 'Address saved successfully.');
    } catch (saveError) {
      if (!handleExpiredSession(saveError)) setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async event => {
    event.preventDefault();
    setMessage('');
    setError('');
    if (password.newPassword !== password.confirmPassword) {
      setError('New Password and Confirm Password do not match.');
      return;
    }
    if (password.newPassword.length < 8) {
      setError('Password must contain at least 8 characters.');
      return;
    }
    if (demoMode) {
      setMessage(demoSaveMessage);
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      return;
    }
    setSaving(true);
    try {
      const { changePassword } = await import('../services/accountService');
      const response = await changePassword({
        current_password: password.currentPassword,
        new_password: password.newPassword,
      });
      setMessage(response?.data?.message || 'Password updated successfully.');
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (saveError) {
      if (!handleExpiredSession(saveError)) setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const saveNotifications = async () => {
    setSaving(true);
    setMessage('');
    setError('');
    if (demoMode) {
      setMessage(demoSaveMessage);
      setSaving(false);
      return;
    }
    try {
      const { updateNotifications } = await import('../services/accountService');
      const response = await updateNotifications({
        email_notifications: notifications.email,
        sms_notifications: notifications.sms,
        whatsapp_notifications: notifications.whatsapp,
      });
      setMessage(response?.data?.message || 'Notification preferences updated successfully.');
    } catch (saveError) {
      if (!handleExpiredSession(saveError)) setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const activationDate = membership?.activatedAt && Number.isFinite(Date.parse(membership.activatedAt))
    ? new Date(membership.activatedAt).toLocaleDateString('en-IN')
    : 'Not available';

  return (
    <>
      <div className="af-page-heading">
        <h1>Your account</h1>
        <p>Your login details, membership summary and account preferences.</p>
        {demoMode && <p role="status">Demo profile data is local to this preview and is not saved to an account.</p>}
      </div>
      <section className="af-account-card">
        <div className="af-avatar" aria-hidden="true">{(profile.name || name || 'M').charAt(0)}</div>
        <h2>{profile.name || name}</h2>
        <span className="af-pill">
          {membership?.membershipStatus === 'ACTIVE'
            ? 'Active membership'
            : membership?.membershipStatus || 'Membership status unavailable'}
        </span>
        <dl>
          <dt>Email</dt>
          <dd>{profile.email || context.email || 'Not available'}</dd>
          <dt>Affiliate ID</dt>
          <dd>{membership?.affiliateId || 'Not available'}</dd>
          <dt>Activation</dt>
          <dd>{activationDate}</dd>
        </dl>
        <div className="af-share-row">
          <Link to={ROUTES.membership}>View membership information →</Link>
        </div>
      </section>
      <section className="af-panel af-account-settings">
        <h2>Account details and preferences</h2>
        <div className="af-account-tabs" role="tablist" aria-label="Account settings">
          {accountTabs.map(tab => (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              className={activeTab === tab ? 'active' : ''}
              key={tab}
              onClick={() => {
                setActiveTab(tab);
                setMessage('');
                setError('');
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        {loading && <p role="status">Loading account details…</p>}
        {!loading && loadError && <p className="af-account-error" role="alert">{loadError}</p>}
        {!loading && message && <p className="af-account-success" role="status">{message}</p>}
        {!loading && error && <p className="af-account-error" role="alert">{error}</p>}

        {!loading && activeTab === 'Profile' && (
          <form className="af-account-form" onSubmit={saveProfile}>
            <label htmlFor="account-name">Name</label>
            <input id="account-name" name="name" value={profile.name} onChange={updateProfileField} required />
            <label htmlFor="account-email">Email</label>
            <input id="account-email" type="email" value={profile.email} readOnly />
            <label htmlFor="account-phone">Phone number</label>
            <input id="account-phone" type="tel" name="phone" value={profile.phone} onChange={updateProfileField} />
            <label htmlFor="account-dob">Date of birth</label>
            <input id="account-dob" type="date" name="dob" value={profile.dob} onChange={updateProfileField} />
            <span className="af-account-label">Gender</span>
            <div className="af-account-choice">
              {['Male', 'Female'].map(gender => (
                <label key={gender}>
                  <input type="radio" name="gender" value={gender} checked={profile.gender === gender} onChange={updateProfileField} />
                  {gender}
                </label>
              ))}
            </div>
            <label htmlFor="account-whatsapp">WhatsApp link</label>
            <input id="account-whatsapp" type="url" name="whatsapp" value={profile.whatsapp} onChange={updateProfileField} placeholder="https://wa.me/91XXXXXXXXXX" />
            <p className="af-account-note">PAN should belong to the same user as the bank account details provided by you. PAN details may not be editable after submission.</p>
            <label htmlFor="account-pan-name">Name as per PAN</label>
            <input id="account-pan-name" name="panName" value={profile.panName} onChange={updateProfileField} required />
            <label htmlFor="account-pan">PAN number</label>
            <input
              id="account-pan"
              name="pan"
              value={profile.pan}
              onChange={event => setProfile(current => ({
                ...current,
                pan: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
              }))}
              placeholder="ABCDE1234F"
              maxLength={10}
              pattern="[A-Z]{5}[0-9]{4}[A-Z]"
              title="Enter a valid PAN number, for example ABCDE1234F"
              required
            />
            <p className="af-account-note">Applicable TDS rate is 1%.</p>
            <label htmlFor="account-gst">GST applicable</label>
            <select id="account-gst" name="gst" value={profile.gst} onChange={updateProfileField}>
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
            <button className="af-primary af-account-save" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </form>
        )}

        {!loading && activeTab === 'Address' && (
          <div className="af-account-form-wrap">
            <h3>Address details</h3>
            <p className="af-account-note">Please provide your personal address. This address is required for raising payouts and invoices.</p>
            <form className="af-account-form" onSubmit={saveAddress}>
              {[
                ['house', 'House / Flat / Building / Street', true],
                ['area', 'Area / Street / Sector', true],
                ['landmark', 'Landmark', false],
                ['pinCode', 'PIN Code', true],
                ['locality', 'Locality', true],
                ['city', 'City / District', true],
              ].map(([field, label, required]) => (
                <label className="af-account-field" key={field}>
                  {label}
                  <input
                    name={field}
                    value={address[field]}
                    onChange={event => setAddress(current => ({
                      ...current,
                      [field]: field === 'pinCode'
                        ? event.target.value.replace(/\D/g, '').slice(0, 6)
                        : event.target.value,
                    }))}
                    required={required}
                    inputMode={field === 'pinCode' ? 'numeric' : undefined}
                    pattern={field === 'pinCode' ? '[0-9]{6}' : undefined}
                  />
                </label>
              ))}
              <label htmlFor="account-state">State</label>
              <select id="account-state" name="state" value={address.state} onChange={event => setAddress(current => ({ ...current, state: event.target.value }))} required>
                <option value="">Select a state</option>
                {indianStates.map(state => <option key={state}>{state}</option>)}
              </select>
              <button className="af-primary af-account-save" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save address'}
              </button>
            </form>
          </div>
        )}

        {!loading && activeTab === 'Manage Password' && (
          <div className="af-account-form-wrap af-password-form-wrap">
            <h3>Change password</h3>
            <form className="af-account-form" onSubmit={savePassword}>
              <label htmlFor="account-current-password">Current password (if already set)</label>
              <input id="account-current-password" type="password" autoComplete="current-password" value={password.currentPassword} onChange={event => setPassword(current => ({ ...current, currentPassword: event.target.value }))} />
              <label htmlFor="account-new-password">New password</label>
              <input id="account-new-password" type="password" autoComplete="new-password" minLength={8} required value={password.newPassword} onChange={event => setPassword(current => ({ ...current, newPassword: event.target.value }))} />
              <label htmlFor="account-confirm-password">Confirm password</label>
              <input id="account-confirm-password" type="password" autoComplete="new-password" minLength={8} required value={password.confirmPassword} onChange={event => setPassword(current => ({ ...current, confirmPassword: event.target.value }))} />
              <button className="af-account-link-button" type="button" onClick={() => {
                setMessage('');
                setError('For password recovery, use the OTP login option with your registered email.');
              }}>
                Forgot password?
              </button>
              <button className="af-primary af-account-save" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Change password'}
              </button>
            </form>
          </div>
        )}

        {!loading && activeTab === 'My Notifications' && (
          <div className="af-account-form-wrap">
            <h3>Transaction updates</h3>
            <p className="af-account-note">Choose how you want to receive transaction updates.</p>
            <div className="af-notification-options">
              {[
                ['email', 'Email'],
                ['sms', 'SMS'],
                ['whatsapp', 'WhatsApp'],
              ].map(([field, label]) => (
                <label key={field}>
                  {label}
                  <input
                    type="checkbox"
                    checked={notifications[field]}
                    onChange={event => setNotifications(current => ({ ...current, [field]: event.target.checked }))}
                  />
                </label>
              ))}
            </div>
            <button className="af-primary af-account-save" type="button" onClick={saveNotifications} disabled={saving}>
              {saving ? 'Saving…' : 'Save preferences'}
            </button>
          </div>
        )}
      </section>
      <section className="af-panel">
        <h2>Need help?</h2>
        <p>Contact support for help with your account.</p>
        <Link to={affiliatePath('support')}>Contact support →</Link>
      </section>
    </>
  );
}
