import { useRef, useState } from 'react';
import { Check, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import { AccountFormActions, AccountSectionHeader } from './AccountPrimitives';
import {
  evaluatePasswordRules,
  evaluatePasswordStrength,
  PASSWORD_MIN_LENGTH,
  validatePasswordDraft,
} from './passwordHelpers';

export default function ManagePasswordSection({
  passwordData,
  saving,
  email = '',
  hasPassword = null,
  hasToken = true,
  onChange,
  onSubmit,
  onCancel,
  onForgotPassword,
}) {
  const [touched, setTouched] = useState({});
  const [visibility, setVisibility] = useState({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });
  const inputRefs = useRef({});

  const requireCurrent = hasPassword === true;
  const showCurrentField = hasPassword !== false;
  const rules = evaluatePasswordRules(passwordData);
  const strength = evaluatePasswordStrength(passwordData.newPassword);
  const errors = validatePasswordDraft(passwordData, { requireCurrent });
  const isFormValid = Object.keys(errors).length === 0;

  function toggleVisibility(field) {
    setVisibility(current => ({ ...current, [field]: !current[field] }));
  }

  function handleCancel() {
    setTouched({});
    setVisibility({ currentPassword: false, newPassword: false, confirmPassword: false });
    onCancel();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const fields = showCurrentField
      ? ['currentPassword', 'newPassword', 'confirmPassword']
      : ['newPassword', 'confirmPassword'];
    setTouched(Object.fromEntries(fields.map(field => [field, true])));

    const firstInvalid = fields.find(field => errors[field]);
    if (firstInvalid) {
      inputRefs.current[firstInvalid]?.focus();
      return;
    }

    const succeeded = await onSubmit(event);
    if (succeeded) {
      setTouched({});
      setVisibility({ currentPassword: false, newPassword: false, confirmPassword: false });
    }
  }

  const confirmErrorVisible = Boolean(
    (touched.confirmPassword || passwordData.confirmPassword.length > 0) && errors.confirmPassword,
  );
  const newErrorVisible = Boolean(
    (touched.newPassword || passwordData.newPassword.length > 0) && errors.newPassword,
  );

  return (
    <div className="account-password-section">
      <AccountSectionHeader
        mode="edit"
        compact
        icon={LockKeyhole}
        title={hasPassword === false ? 'Create Password' : 'Manage Password'}
        subtitle={
          hasPassword === false
            ? 'Set a password for your account in addition to Email OTP sign-in.'
            : 'Update your password to keep your ZayloPe account secure.'
        }
      />

      <form className="account-password-form" onSubmit={handleSubmit} noValidate>
        <div className="account-bank-trust-bar">
          <div className="account-bank-trust-info">
            <span className="account-bank-trust-icon" aria-hidden="true">
              <ShieldCheck size={18} />
            </span>
            <div>
              <strong>Account Protection</strong>
              <span>Use 8+ chars with uppercase, lowercase, and a number.</span>
            </div>
          </div>
          <span
            className={`account-bank-status-pill${
              strength.label === 'Strong' || strength.label === 'Good'
                ? ' is-verified'
                : strength.label === 'Weak' && passwordData.newPassword
                  ? ' is-error'
                  : ''
            }`}
          >
            {passwordData.newPassword ? `${strength.label} password` : 'Password rules'}
          </span>
        </div>
        {email && (
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={email}
            readOnly
            hidden
            tabIndex={-1}
            aria-hidden="true"
          />
        )}
        <fieldset className="account-password-fields" disabled={saving || !hasToken}>
          {showCurrentField && (
            <div className="account-form-field">
              <div className="account-field-label-row">
                <label htmlFor="current-password">
                  Current Password{hasPassword === null ? <> <span>(if already set)</span></> : ''}
                </label>
              </div>
              <div className="account-password-input-wrap">
                <input
                  ref={node => { inputRefs.current.currentPassword = node; }}
                  id="current-password"
                  type={visibility.currentPassword ? 'text' : 'password'}
                  name="currentPassword"
                  autoComplete="current-password"
                  value={passwordData.currentPassword}
                  onChange={onChange}
                  onBlur={() => setTouched(current => ({ ...current, currentPassword: true }))}
                  placeholder="Enter current password"
                  aria-invalid={Boolean(touched.currentPassword && errors.currentPassword)}
                  aria-describedby={
                    touched.currentPassword && errors.currentPassword
                      ? 'current-password-error'
                      : (hasPassword === null ? 'current-password-help' : undefined)
                  }
                />
                <button
                  type="button"
                  className="account-password-toggle"
                  onClick={() => toggleVisibility('currentPassword')}
                  aria-label={visibility.currentPassword ? 'Hide current password' : 'Show current password'}
                  aria-pressed={visibility.currentPassword}
                >
                  {visibility.currentPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              <div className="account-password-subrow">
                {touched.currentPassword && errors.currentPassword ? (
                  <small id="current-password-error" className="account-field-error" role="alert">
                    {errors.currentPassword}
                  </small>
                ) : hasPassword === null ? (
                  <small id="current-password-help">
                    Leave blank if you have not set a password yet.
                  </small>
                ) : null}
                <div className="account-forgot-password">
                  <button
                    type="button"
                    onClick={onForgotPassword}
                    aria-label="Forgot password? Recover via Email OTP"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="account-form-field">
            <div className="account-field-label-row">
              <label htmlFor="new-password">New Password</label>
            </div>
            <div className="account-password-input-wrap">
              <input
                ref={node => { inputRefs.current.newPassword = node; }}
                id="new-password"
                type={visibility.newPassword ? 'text' : 'password'}
                name="newPassword"
                autoComplete="new-password"
                value={passwordData.newPassword}
                onChange={onChange}
                onBlur={() => setTouched(current => ({ ...current, newPassword: true }))}
                placeholder="Enter new password"
                minLength={PASSWORD_MIN_LENGTH}
                required
                aria-invalid={newErrorVisible}
                aria-describedby="new-password-rules"
              />
              <button
                type="button"
                className="account-password-toggle"
                onClick={() => toggleVisibility('newPassword')}
                aria-label={visibility.newPassword ? 'Hide new password' : 'Show new password'}
                aria-pressed={visibility.newPassword}
              >
                {visibility.newPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>

            {strength.level > 0 && (
              <div className="account-password-strength" aria-live="polite">
                <div className="account-password-strength-bars" aria-hidden="true">
                  {[1, 2, 3, 4].map(step => (
                    <span
                      key={step}
                      className={step <= strength.level ? `is-${strength.tone}` : ''}
                    />
                  ))}
                </div>
                <span className={`account-password-strength-label is-${strength.tone}`}>
                  {strength.label}
                </span>
              </div>
            )}

            <div id="new-password-rules" className="account-password-rules" aria-live="polite">
              <span className={rules.minLengthMet ? 'account-password-rule is-met' : 'account-password-rule'}>
                {rules.minLengthMet ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <span className="account-rule-dot" aria-hidden="true" />
                )}
                At least {PASSWORD_MIN_LENGTH} characters
              </span>
            </div>
            {newErrorVisible && (
              <small className="account-field-error" role="alert">
                {errors.newPassword}
              </small>
            )}
          </div>

          <div className="account-form-field">
            <div className="account-field-label-row">
              <label htmlFor="confirm-password">Confirm New Password</label>
            </div>
            <div className="account-password-input-wrap">
              <input
                ref={node => { inputRefs.current.confirmPassword = node; }}
                id="confirm-password"
                type={visibility.confirmPassword ? 'text' : 'password'}
                name="confirmPassword"
                autoComplete="new-password"
                value={passwordData.confirmPassword}
                onChange={onChange}
                onBlur={() => setTouched(current => ({ ...current, confirmPassword: true }))}
                placeholder="Re-enter new password"
                minLength={PASSWORD_MIN_LENGTH}
                required
                aria-invalid={confirmErrorVisible}
                aria-describedby={confirmErrorVisible ? 'confirm-password-error' : undefined}
              />
              <button
                type="button"
                className="account-password-toggle"
                onClick={() => toggleVisibility('confirmPassword')}
                aria-label={visibility.confirmPassword ? 'Hide confirm new password' : 'Show confirm new password'}
                aria-pressed={visibility.confirmPassword}
              >
                {visibility.confirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
            {confirmErrorVisible ? (
              <small id="confirm-password-error" className="account-field-error" role="alert">
                {errors.confirmPassword}
              </small>
            ) : rules.matchesConfirm ? (
              <div className="account-password-rules">
                <span className="account-password-rule is-met">
                  <Check size={14} aria-hidden="true" />
                  Passwords match
                </span>
              </div>
            ) : null}
          </div>

          <AccountFormActions
            onCancel={handleCancel}
            submitLabel={hasPassword === false ? 'Create Password' : 'Update Password'}
            savingLabel="Updating..."
            saving={saving}
            submitDisabled={!hasToken || !isFormValid}
            submitClassName="account-save account-password-save"
          />
        </fieldset>
      </form>
    </div>
  );
}
